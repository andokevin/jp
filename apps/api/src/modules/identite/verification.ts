/**
 * Vérification boutique (KYC) — la logique, F0.6
 *
 * Spec technique : `docs/specs/F0.6-verification-technique.md`. Les numéros de
 * paragraphe cités ici renvoient à elle.
 *
 * **Deux niveaux** : le dossier (`verification_request`, ce que la boutique
 * voit) et la tentative (`verification_session`, un passage chez Didit). Le
 * service parle à l'interface `Prestataire`, jamais à Didit directement.
 *
 * **Le déroulé complet, dans l'ordre où il se produit** :
 *
 *   1. `deposer` — Didit crée (ou rend) une session ; on écrit dossier +
 *      tentative + boutique `pending`, dans une transaction. L'URL rendue n'est
 *      écrite nulle part.
 *   2. La personne passe chez Didit. Didit envoie des webhooks : la route
 *      n'empile que l'identifiant de session (`webhook-didit.ts`).
 *   3. `appliquerDecision` — le travailleur RELIT `GET /decision/` (D2), lit le
 *      verdict en mémoire (`lireVerdict`, D3), puis décide en compare-and-swap
 *      (§6.3) : tentative, dossier, boutique et empreinte dans la même
 *      transaction.
 *   4. `reconcilier` — toutes les dix minutes, relit ce que les webhooks
 *      perdus n'ont pas fait avancer (§7).
 */
import { createHmac } from 'node:crypto';
import { verification as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { depotVerification as depot } from './repository.js';
import { ERREURS } from './erreurs.js';
import { erreurs as erreursPlateforme } from '../../plateforme/erreurs.js';
import { journaliser } from '../../plateforme/audit.js';
import { contexte } from '../../plateforme/contexte.js';
import { EVENEMENTS, journal, mesurer, mesures } from '../../observabilite/index.js';
import {
  PrestataireIndisponible,
  type Decision,
  type Prestataire,
  type SessionPrestataire,
} from './prestataire/didit.js';

export interface DependancesVerification {
  readonly prestataire: Prestataire;
  /** Le poivre du HMAC d'empreinte (D4). */
  readonly poivre: string;
  /** L'horloge, injectable : l'âge et les délais se testent sans attendre. */
  readonly maintenant?: () => Date;
}

/** Les actions du journal d'audit (§11). Une décision automatique s'y écrit comme une humaine. */
export const ACTIONS_VERIFICATION = {
  deposee: 'verification.deposee',
  approuvee: 'verification.approuvee',
  refusee: 'verification.refusee',
  pieceAcces: 'verification.piece.acces',
} as const;

const FINAUX = new Set(['Approved', 'Declined']);

/**
 * Les statuts du prestataire qui proposent « Reprendre ».
 *
 * La spec en cite trois (`Abandoned`, `Awaiting User`, `Expired`, §8.2).
 * `Not Started` s'y ajoute : l'application a été tuée entre le dépôt et
 * l'ouverture du navigateur, la session existe et n'a jamais été ouverte —
 * sans reprise, la personne attendrait un verdict qui ne viendra pas.
 */
const REPRISE = new Set(['Abandoned', 'Awaiting User', 'Expired', 'Not Started']);

// ═══════════════════════════════════════════════════════════════════════════
// La lecture du verdict — pure, en mémoire (D3)
// ═══════════════════════════════════════════════════════════════════════════

/** Ce que la décision de Didit laisse en base : des booléens, des codes, une empreinte. */
export interface VerdictLu {
  readonly pieceOk: boolean | null;
  readonly vivaciteOk: boolean | null;
  readonly visageOk: boolean | null;
  readonly amlOk: boolean | null;
  readonly majeur: boolean | null;
  readonly nomConcordant: boolean | null;
  readonly avertissements: string[];
  /** HMAC du numéro de pièce, ou `null` si Didit n'en a pas lu (D4). */
  readonly empreinte: string | null;
  /** `null` = rien ne s'oppose, sous réserve de l'unicité de la pièce (vérifiée en base). */
  readonly motif: contrat.RefusalReason | null;
}

/** Les codes de Didit qui disent « ce n'est pas un original ». */
const FALSIFICATION = new Set([
  'SCREEN_CAPTURE_DETECTED',
  'PRINTED_COPY_DETECTED',
  'PORTRAIT_MANIPULATION_DETECTED',
  'PUBLIC_DOCUMENT_IMAGE_DETECTED',
  'ID_DOCUMENT_IN_BLOCKLIST',
  'MRZ_VALIDATION_FAILED',
  'BARCODE_SIGNATURE_INVALID',
  'QR_VALIDATION_FAILED',
]);
const MINORITE = new Set(['AGE_BELOW_MINIMUM', 'MINIMUM_AGE_NOT_MET']);
const PEREMPTION = 'DOCUMENT_EXPIRED';
/**
 * La discordance entre le nom DÉCLARÉ (`expected_details`) et la pièce. La
 * spec §6.2 citait `DATA_INCONSISTENT` : c'est un autre code, qui signale une
 * incohérence INTERNE à la pièce (OCR). Voir §3.6 « écarts ».
 */
const NOM_DIFFERENT = 'FULL_NAME_MISMATCH_WITH_PROVIDED';

/** Tous approuvés ⇒ vrai ; un seul non approuvé ⇒ faux ; contrôle absent ⇒ `null`. */
function tousApprouves(
  controles: readonly { status: string }[] | null | undefined,
): boolean | null {
  if (!controles || controles.length === 0) return null;
  return controles.every((c) => c.status === 'Approved');
}

/** La date du jour à Antananarivo (UTC+3, sans heure d'été) — l'anniversaire se juge en date locale. */
function jourLocal(maintenant: Date): string {
  return new Date(maintenant.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
}

/** `AAAA-MM-JJ` : a-t-on 18 ans révolus ce jour-là ? Comparaison de chaînes, sans flottant. */
export function estMajeur(dateNaissance: string, maintenant: Date): boolean | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateNaissance)) return null;
  // Bien formée mais impossible (« 1990-13-45 ») : on ne conclut rien.
  const d = new Date(`${dateNaissance}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== dateNaissance) return null;
  const jour = jourLocal(maintenant);
  const annee = Number(jour.slice(0, 4)) - 18;
  return dateNaissance <= `${annee}${jour.slice(4)}`;
}

export function empreintePiece(poivre: string, etat: string, numero: string): string {
  return createHmac('sha256', poivre)
    .update(`${etat.trim().toUpperCase()}:${numero.replace(/\s+/g, '').toUpperCase()}`)
    .digest('hex');
}

/**
 * Lit la décision de Didit et rend ce que JP en retient.
 *
 * **La date de naissance, la date d'expiration et le numéro de pièce ne
 * sortent pas de cette fonction** *(D3)* : on en tire un booléen, un booléen
 * et un HMAC. Aucun appelant ne peut les journaliser, il ne les voit jamais.
 *
 * **L'ordre des motifs compte** *(§6.2)* : la minorité d'abord, parce que
 * c'est le seul refus qui ferme définitivement et qu'il doit l'emporter sur un
 * motif réparable ; puis la pièce, le visage, le nom, et le filtrage AML en
 * dernier — c'est le seul motif qui ne dit pas quoi corriger.
 */
export function lireVerdict(
  decision: Decision,
  o: { readonly poivre: string; readonly maintenant: Date },
): VerdictLu {
  const pieces = decision.id_verifications ?? [];
  const tous = [
    ...pieces,
    ...(decision.liveness_checks ?? []),
    ...(decision.face_matches ?? []),
    ...(decision.aml_screenings ?? []),
  ];
  const avertissements = [
    ...new Set(tous.flatMap((c) => (c.warnings ?? []).map((w) => w.risk))),
  ].sort();
  const a = (code: string) => avertissements.includes(code);

  const pieceOk = tousApprouves(pieces);
  const vivaciteOk = tousApprouves(decision.liveness_checks);
  const visageOk = tousApprouves(decision.face_matches);
  const amlOk = tousApprouves(decision.aml_screenings);

  const naissance = pieces.find((p) => p.date_of_birth)?.date_of_birth ?? null;
  const expiration = pieces.find((p) => p.expiration_date)?.expiration_date ?? null;
  const piece = pieces.find((p) => p.issuing_state && p.document_number);

  // Deux barrières pour la majorité (R-V6) : la règle d'âge du flux Didit, qui
  // se change d'un clic dans une console, et ce calcul, qui vit dans le dépôt.
  const majeur = avertissements.some((w) => MINORITE.has(w))
    ? false
    : naissance
      ? estMajeur(naissance, o.maintenant)
      : null;
  const expiree =
    a(PEREMPTION) ||
    (expiration !== null &&
      /^\d{4}-\d{2}-\d{2}$/.test(expiration) &&
      expiration < jourLocal(o.maintenant));
  const nomConcordant = a(NOM_DIFFERENT) ? false : pieceOk === null ? null : true;
  const empreinte = piece
    ? empreintePiece(o.poivre, piece.issuing_state!, piece.document_number!)
    : null;

  const motif = ((): contrat.RefusalReason | null => {
    if (majeur === false) return 'MINEUR';
    if (pieceOk === false || expiree) {
      if (expiree) return 'PIECE_EXPIREE';
      if (avertissements.some((w) => FALSIFICATION.has(w))) return 'PIECE_NON_AUTHENTIQUE';
      if (nomConcordant === false) return 'NOM_MOBILE_MONEY_DIFFERENT';
      return 'PIECE_ILLISIBLE';
    }
    if (vivaciteOk === false) return 'VISAGE_NON_CONFORME';
    if (visageOk === false) return 'VISAGE_DIFFERENT';
    if (nomConcordant === false) return 'NOM_MOBILE_MONEY_DIFFERENT';
    if (amlOk === false) return 'CONTROLE_COMPLEMENTAIRE';
    // Refusé sans cause lisible : on ne l'invente pas (R-V3). Le seul motif
    // honnête renvoie vers une adresse, avec le numéro de dossier.
    if (decision.status !== 'Approved') return 'CONTROLE_COMPLEMENTAIRE';
    // Approuvé, mais JP ne peut pas faire ses deux contrôles à lui (§6.2) :
    // sans date de naissance ni numéro, ni majorité ni unicité ne se prouvent.
    if (majeur === null || empreinte === null) return 'PIECE_ILLISIBLE';
    return null;
  })();

  return {
    pieceOk,
    vivaciteOk,
    visageOk,
    amlOk,
    majeur,
    nomConcordant,
    avertissements,
    empreinte,
    motif,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Les projections vers le contrat
// ═══════════════════════════════════════════════════════════════════════════

function statutProjete(statut: string): contrat.DossierStatus {
  if (statut === 'accepted') return 'verifiee';
  if (statut === 'rejected') return 'refusee';
  return 'en_cours';
}

function motifProjete(motif: string | null): contrat.RefusalReason | null {
  return motif !== null && (contrat.REFUSAL_REASONS as readonly string[]).includes(motif)
    ? (motif as contrat.RefusalReason)
    : null;
}

/** Didit n'offre pas `mg` à coup sûr (§13, point 2) : français par défaut. */
function languePrestataire(): string {
  return contexte()?.language === 'en' ? 'en' : 'fr';
}

// ═══════════════════════════════════════════════════════════════════════════
// Le service
// ═══════════════════════════════════════════════════════════════════════════

type Mode =
  | { readonly type: 'depot'; readonly msisdn: string; readonly nomTitulaire: string }
  | { readonly type: 'tentative' };

async function ouvrirTentative(
  db: PrismaClient,
  deps: DependancesVerification,
  userId: string,
  mode: Mode,
): Promise<contrat.DepositResponse> {
  // ── 1. Les refus qui ne coûtent rien au prestataire ────────────────────────
  const boutique = await depot.boutiqueDuProprietaire(db, userId);
  // RG-1 : le propriétaire, pas un membre d'équipe. Sans boutique à soi, rien à vérifier.
  if (!boutique) throw erreursPlateforme.nonAutorise();
  if (boutique.verificationStatus === 'verified') throw ERREURS.DOSSIER_DEJA_VALIDE();

  const dossier = await depot.dernierDossier(db, userId);
  if (dossier?.refusDefinitif) throw ERREURS.REFUS_DEFINITIF();
  if (dossier?.statut === 'accepted') throw ERREURS.DOSSIER_DEJA_VALIDE();
  if (mode.type === 'tentative' && !dossier) throw erreursPlateforme.introuvable();

  // Un dossier en cours ne change pas de valeurs déclarées : « déposer » alors
  // qu'on attend, c'est le même geste que « reprendre » (§8.1). Un dossier
  // refusé, lui, prend les valeurs nouvelles — c'est ainsi qu'on corrige un nom.
  const declare =
    mode.type === 'depot' && dossier?.statut !== 'in_progress' && dossier?.statut !== 'pending'
      ? { msisdn: mode.msisdn, nomTitulaire: mode.nomTitulaire }
      : undefined;
  const nomTitulaire =
    declare?.nomTitulaire ??
    dossier?.nomTitulaireDeclare ??
    (mode.type === 'depot' ? mode.nomTitulaire : '');

  // ── 2. Le prestataire D'ABORD ───────────────────────────────────────────
  // S'il est indisponible, rien n'est écrit : le dépôt n'a rien consommé et se
  // refait tel quel (fonctionnel §5.11). La création est idempotente par
  // `vendor_data` (D5) — une reprise rend la session inachevée existante.
  let session: SessionPrestataire;
  try {
    session = await deps.prestataire.creerSession({
      vendorData: userId,
      nomTitulaire,
      langue: languePrestataire(),
    });
  } catch (e) {
    if (e instanceof PrestataireIndisponible) {
      mesures.compter('verification.prestataire.indisponible');
      throw ERREURS.PRESTATAIRE_INDISPONIBLE();
    }
    throw e;
  }

  // ── 3. Dossier, tentative, boutique : ensemble ou pas du tout ─────────────
  const { dossierId, tentativeId, nouvelle } = await db.$transaction(async (tx) => {
    await depot.verrouillerUtilisateur(tx, userId);
    // Relu SOUS le verrou : un second appui a pu créer le dossier entre-temps.
    let courant = await depot.dernierDossier(tx, userId);
    if (courant?.refusDefinitif) throw ERREURS.REFUS_DEFINITIF();
    if (courant?.statut === 'accepted') throw ERREURS.DOSSIER_DEJA_VALIDE();

    if (!courant) {
      if (mode.type !== 'depot') throw erreursPlateforme.introuvable();
      const cree = await depot.creerDossier(tx, {
        userId,
        msisdn: mode.msisdn,
        nomTitulaire: mode.nomTitulaire,
      });
      courant = { ...cree, tentatives: [] };
    } else if (courant.statut === 'rejected') {
      await depot.rouvrirDossier(tx, courant.id, declare);
    }

    const existante = await depot.tentativeParSession(tx, session.sessionId);
    if (existante?.decideLe) {
      // Le prestataire rend une session DÉJÀ décidée : rouvrir le dossier
      // dessus le bloquerait pour toujours (la réconciliation ne relit pas une
      // tentative décidée). On annule tout — la transaction aussi — et on le
      // dit comme une indisponibilité : c'est un défaut de son côté.
      journal('error', 'verification: le prestataire a rendu une session décidée', {
        sessionId: session.sessionId,
      });
      throw ERREURS.PRESTATAIRE_INDISPONIBLE();
    }
    const tentative =
      existante ??
      (await depot.creerTentative(tx, {
        dossierId: courant.id,
        sessionId: session.sessionId,
        statut: session.statut,
        fluxId: session.fluxId,
        fluxVersion: session.fluxVersion,
      }));

    await depot.statutBoutique(tx, userId, 'pending');
    return { dossierId: courant.id, tentativeId: tentative.id, nouvelle: existante === null };
  });

  if (nouvelle) {
    // Ni l'URL ni le nom déclaré dans le journal : l'identifiant suffit à enquêter.
    await journaliser(db, {
      action: ACTIONS_VERIFICATION.deposee,
      cibleType: 'verification_request',
      targetId: dossierId,
      apres: { tentativeId },
      actorId: userId,
    });
    mesures.compter('verification.tentative.ouverte');
  }

  return { dossierId, tentativeId, url: session.url, expireLe: null, statut: 'en_cours' };
}

export type IssueDecision =
  'inconnue' | 'deja-decidee' | 'intermediaire' | 'approuvee' | 'refusee' | 'sans-effet';

export const verification = {
  /** `POST /boutique/verification` — déposer (§8.1). */
  deposer(
    db: PrismaClient,
    deps: DependancesVerification,
    userId: string,
    corps: contrat.DepositRequest,
  ) {
    return ouvrirTentative(db, deps, userId, { type: 'depot', ...corps });
  },

  /** `POST /boutique/verification/tentative` — reprendre ou recommencer (§8.3). */
  tenter(db: PrismaClient, deps: DependancesVerification, userId: string) {
    return ouvrirTentative(db, deps, userId, { type: 'tentative' });
  },

  /**
   * `GET /boutique/verification` — suivre (§8.2).
   *
   * **`url` vaut toujours `null` ici** — écart assumé à §8.2 *(voir §3.6)*.
   * Cette route est interrogée toutes les 5 à 30 secondes : y rendre l'URL
   * multiplierait les expositions d'un droit au porteur, et chaque appel
   * coûterait un aller-retour chez Didit. « Reprendre » passe par
   * `POST /tentative`, qui rend l'URL une fois, au moment où elle sert.
   */
  async statut(db: PrismaClient, userId: string): Promise<contrat.StatusResponse> {
    const boutique = await depot.boutiqueDuProprietaire(db, userId);
    if (!boutique) throw erreursPlateforme.nonAutorise();

    const dossier = await depot.dernierDossier(db, userId);
    if (!dossier) {
      return {
        statut: 'absente',
        dossierId: null,
        nomTitulaire: null,
        reprisePossible: false,
        url: null,
        motif: null,
        refusDefinitif: false,
        deposeLe: null,
        decideLe: null,
      };
    }
    const tentative = dossier.tentatives[0] ?? null;
    const statut = statutProjete(dossier.statut);
    return {
      statut,
      dossierId: dossier.id,
      nomTitulaire: dossier.nomTitulaireDeclare,
      reprisePossible:
        statut === 'en_cours' && tentative !== null && REPRISE.has(tentative.statutPrestataire),
      url: null,
      motif: statut === 'refusee' ? motifProjete(dossier.motifDecision) : null,
      refusDefinitif: dossier.refusDefinitif,
      // Le dépôt de la tentative EN COURS : c'est lui qui fait changer la
      // phrase d'attente au-delà de cinq minutes (D8).
      deposeLe: (tentative?.creeLe ?? dossier.creeLe).toISOString(),
      decideLe: statut === 'en_cours' ? null : (tentative?.decideLe?.toISOString() ?? null),
    };
  },

  /**
   * Le travail de la file `verification` : relire, puis décider (§6).
   *
   * **Idempotent par construction** : une tentative décidée sort à la
   * première ligne, et le compare-and-swap arbitre deux travailleurs
   * simultanés. Un rejeu ne produit rien.
   */
  async appliquerDecision(
    db: PrismaClient,
    deps: DependancesVerification,
    sessionId: string,
  ): Promise<IssueDecision> {
    const maintenant = (deps.maintenant ?? (() => new Date()))();

    const tentative = await depot.tentativeParSession(db, sessionId);
    if (!tentative) {
      // Une session créée ailleurs (autre environnement, console Didit) : rien
      // à faire, et surtout pas une erreur — le travail serait rejoué cinq fois.
      journal('warn', 'verification: session inconnue', { sessionId });
      return 'inconnue';
    }
    if (tentative.decideLe !== null) return 'deja-decidee';

    // Hors transaction : un appel sortant ne tient pas un verrou de ligne.
    // `PrestataireIndisponible` remonte : la file réessaie, avec recul.
    const decision = await deps.prestataire.lireDecision(sessionId);

    if (!FINAUX.has(decision.status)) {
      await depot.noterStatut(db, sessionId, decision.status, maintenant);
      if (decision.status === 'Kyc Expired') {
        // Aucune péremption n'est configurée : on ne dévérifie PAS (§6.1).
        journal('warn', 'verification: Kyc Expired reçu, sans effet', { sessionId });
      }
      mesures.compter(
        `verification.tentative.statut.${decision.status.toLowerCase().replace(/\s+/g, '_')}`,
      );
      return 'intermediaire';
    }

    const verdict = lireVerdict(decision, { poivre: deps.poivre, maintenant });
    const userId = tentative.dossier.demandeurId;

    const { issue, motif } = await db.$transaction(
      async (tx): Promise<{ issue: IssueDecision; motif: contrat.RefusalReason | null }> => {
        // Le MÊME verrou que le dépôt : sans lui, un « Reprendre » concurrent
        // réécrirait `pending` sur une boutique qu'on est en train de passer
        // `verified`, ou ouvrirait une tentative que cette décision ne verrait pas.
        await depot.verrouillerUtilisateur(tx, userId);

        // Unicité de la pièce (D4) — la seule vérification qui demande la base.
        let motif = verdict.motif;
        const proprietaire = verdict.empreinte
          ? await depot.proprietaireEmpreinte(tx, verdict.empreinte)
          : null;
        if (motif === null && proprietaire !== null && proprietaire !== userId) {
          motif = 'PIECE_DEJA_UTILISEE';
        }
        const accepte = motif === null;

        // Le compare-and-swap : verdicts et motif DANS la même requête (§3.6).
        const touchees = await depot.decider(tx, sessionId, {
          statut: decision.status,
          pieceOk: verdict.pieceOk,
          vivaciteOk: verdict.vivaciteOk,
          visageOk: verdict.visageOk,
          amlOk: verdict.amlOk,
          majeur: verdict.majeur,
          nomConcordant: verdict.nomConcordant,
          avertissements: verdict.avertissements,
          motif,
          maintenant,
        });
        if (touchees === 0) return { issue: 'deja-decidee', motif };

        const dossier = await depot.dossier(tx, tentative.dossierId);
        // Un dossier déjà conclu ne se rouvre pas par une tentative ancienne
        // (et un refus définitif est figé par la base de toute façon).
        if (!dossier || dossier.statut === 'accepted' || dossier.refusDefinitif) {
          return { issue: 'sans-effet', motif };
        }
        // Seule la DERNIÈRE tentative conclut le dossier, dans un sens comme
        // dans l'autre. Un refus ancien fermerait la tentative en cours ; une
        // approbation ancienne publierait un numéro que Didit n'a jamais vu
        // confronté au nom — le nom déclaré a pu être corrigé depuis (RG-6).
        // La tentative reste décidée : la trace est là, l'effet non.
        const derniere = await depot.derniereTentative(tx, dossier.id);
        if (derniere?.id !== tentative.id) return { issue: 'sans-effet', motif };

        // L'empreinte s'écrit à l'approbation ET au refus pour minorité : sans
        // la seconde, un mineur refusé redéposerait sous un autre compte (R-V6).
        if (verdict.empreinte && proprietaire === null && (accepte || motif === 'MINEUR')) {
          await depot.poserEmpreinte(tx, verdict.empreinte, userId);
        }
        await depot.conclureDossier(tx, dossier.id, {
          accepte,
          motif,
          refusDefinitif: motif === 'MINEUR',
        });
        await depot.statutBoutique(
          tx,
          userId,
          accepte ? 'verified' : 'rejected',
          accepte ? dossier.msisdnDeclare : null,
        );
        return { issue: accepte ? 'approuvee' : 'refusee', motif };
      },
    );

    // Après COMMIT, hors transaction : `journaliser` avale ses erreurs, et une
    // insertion ratée DANS la transaction l'aurait annulée tout entière. Le
    // prix : un processus tué entre COMMIT et cette ligne perd la trace — la
    // décision, elle, est en base, sur la tentative.
    if (issue === 'sans-effet') {
      // Une décision tombée sur une tentative dépassée : la personne devra
      // refaire le parcours sur la plus récente. S'il monte, la reprise ouvre
      // trop de sessions neuves.
      mesures.compter('verification.decision.sans_effet');
    }
    if (issue === 'approuvee' || issue === 'refusee') {
      await journaliser(db, {
        action:
          issue === 'approuvee' ? ACTIONS_VERIFICATION.approuvee : ACTIONS_VERIFICATION.refusee,
        cibleType: 'verification_request',
        targetId: tentative.dossierId,
        apres: { tentativeId: tentative.id, statut: decision.status, motif },
      });
      mesures.observer(
        'verification.delai_secondes',
        Math.round((maintenant.getTime() - tentative.creeLe.getTime()) / 1000),
      );
      if (issue === 'approuvee') mesurer(EVENEMENTS.vendeurVerifie, {});
      else mesures.compter(`verification.refus.${motif}`);
    }
    return issue;
  },

  /**
   * Le balayage de réconciliation (§7) — toutes les dix minutes.
   *
   * **Obligatoire, pas confortable** : Didit abandonne un webhook après deux
   * réessais. Sans ce balayage, un incident de trente minutes laisserait des
   * dossiers bloqués pour toujours. Rend le nombre de tentatives RATTRAPÉES
   * (décidées par ce balayage) : s'il monte, des webhooks se perdent.
   */
  async reconcilier(
    db: PrismaClient,
    deps: DependancesVerification,
  ): Promise<{ purgees: number; relues: number; rattrapees: number }> {
    const maintenant = (deps.maintenant ?? (() => new Date()))();
    const purgees = await depot.purger(db, maintenant);
    const aRelire = await depot.tentativesARelire(db, maintenant);

    let rattrapees = 0;
    for (const { sessionPrestataire } of aRelire) {
      try {
        const issue = await verification.appliquerDecision(db, deps, sessionPrestataire);
        if (issue === 'approuvee' || issue === 'refusee') rattrapees += 1;
      } catch (e) {
        // Une tentative en panne ne bloque pas les suivantes ; elle sera
        // relue au prochain balayage.
        journal('error', 'verification: reconciliation en échec', {
          sessionId: sessionPrestataire,
          erreur: e instanceof Error ? e.name : 'inconnue',
        });
      }
    }
    if (rattrapees > 0) mesures.compter('verification.reconciliation.rattrapage', rattrapees);
    return { purgees, relues: aRelire.length, rattrapees };
  },
};
