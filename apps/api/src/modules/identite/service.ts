/**
 * Identite — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 */
import { createHash, randomInt } from 'node:crypto';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { depot } from './repository.js';
import { ERREURS } from './erreurs.js';
import {
  ouvrirSession,
  rafraichirSession,
  revoquerSession,
  revoquerToutesLesSessions,
  marquerReverifiee,
  type Identite,
} from '../../plateforme/auth.js';
import { erreurs as erreursPlateforme } from '../../plateforme/erreurs.js';
import { rattacherInvite } from '../../plateforme/invite.js';
import { parametresOtp } from './parametres-otp.js';
import { recuperation } from './recuperation.js';
import { adresseReservee } from './changementEmail.js';
import { journaliser, ACTIONS } from '../../plateforme/audit.js';
import { contexte } from '../../plateforme/contexte.js';
import { courrielCode, envoyerSansAttendre } from '../notification/index.js';
import { EVENEMENTS, mesurer } from '../../observabilite/index.js';
import { EMIS } from './events.js';
import { auth, legal } from '@jp/contracts';

// Hash du mot de passe (SHA-256 pour la structure actuelle, Argon2id plus tard)
function hashMotDePasse(password: string): string {
  return createHash('sha256').update(password).digest('hex');
}

// Hash du code OTP
function hashOtp(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

/**
 * F0.10 (RI-4, RI-5) — reprend la session invitée, SANS jamais faire échouer
 * la connexion qui l'appelle.
 *
 * `undefined` sans jeton : la réponse n'annonce alors rien. Toute erreur rend
 * 0 : à cet instant le code est consommé et la session ouverte — lever ici
 * ferait rejouer un code mort (`OTP_EXPIRE`) pour une réservation qui, au
 * pire, expire seule, et dont l'intention reste sur l'appareil.
 */
async function reprendreInvite(
  db: PrismaClient,
  guestToken: string | undefined,
  userId: string,
): Promise<number | undefined> {
  if (guestToken === undefined) return undefined;
  try {
    const n = await rattacherInvite(db, guestToken, userId);
    // Deux événements : l'entonnoir compte les reprises RÉELLES ; un jeton
    // refusé (inconnu, expiré, déjà repris) est un autre signal.
    if (n === null) {
      mesurer(EVENEMENTS.inviteJetonRefuse);
      return 0;
    }
    mesurer(EVENEMENTS.inviteRattachee, { reservations: n });
    return n;
  } catch (erreur) {
    mesurer(EVENEMENTS.inviteRattachementEchoue, { erreur: String(erreur) });
    return 0;
  }
}

export const service = {
  /** Étape 1 : Demande d'envoi d'un code OTP. (R-C9 : réponse identique) */
  async demanderCode(
    db: PrismaClient,
    params: { email: string; purpose?: 'signup' | 'login' | 'reverify' },
  ) {
    const email = params.email.toLowerCase();
    const utilisateurExistant = await depot.trouverParEmail(db, email);
    const reglages = await parametresOtp(db);

    const purpose = params.purpose ?? 'signup';

    // R-C9 — la réponse est identique que le compte existe ou non. Une
    // demande n'a pas de sens quand on inscrit une adresse déjà prise, ou
    // qu'on envoie un code de connexion à une adresse inconnue. `reverify`
    // s'aligne sur `login` : la personne est déjà authentifiée.
    const sansObjet =
      (purpose === 'signup' && utilisateurExistant !== null) ||
      (purpose !== 'signup' && utilisateurExistant === null);

    // F0.14 RD-4 — MÊME TRAVAIL dans les deux cas : tirer un code, le hacher,
    // écrire une ligne. Jusqu'ici la demande sans objet sortait avant
    // l'écriture ; plus rapide, elle disait par sa durée si l'adresse avait un
    // compte. Sa ligne naît consommée : personne ne connaît ce code, et
    // `trouverDernierOtp` ne lit que les lignes non consommées.
    const code = randomInt(100000, 999999).toString();
    const ctx = contexte();
    const maintenant = Date.now();
    await depot.enregistrerCodeOtp(
      db,
      email,
      hashOtp(code),
      new Date(maintenant + reglages.ttlS * 1000),
      {
        ...(sansObjet ? { consumedAt: new Date(maintenant) } : {}),
        ...(ctx?.ipAddress ? { ipAddress: ctx.ipAddress } : {}),
      },
    );

    if (!sansObjet) {
      mesurer(EVENEMENTS.codeOtpEnvoye, { purpose });
      // Lot MVP 1 — le code part par courriel, SANS ATTENDRE : la réponse
      // doit durer autant que pour une adresse sans compte (F0.14 RD-4).
      void envoyerSansAttendre(courrielCode(email, code, reglages.ttlS, ctx?.language ?? 'mg'));
      // ⚠️ DÉVELOPPEMENT UNIQUEMENT — le code en clair dans le journal.
      //
      // Opt-in EXPLICITE : sans OTP_EN_CLAIR=1, rien ne s'affiche. Une garde
      // `NODE_ENV !== 'production'` s'ouvrirait toute seule le jour où la
      // variable n'est pas posée sur le serveur — et c'est fréquent.
      //
      // `console.warn` et NON `journal()` : le nettoyeur d'observabilité
      // retire les clés `code` et `codeOtp`. C'est volontaire.
      if (process.env['OTP_EN_CLAIR'] === '1') {
        console.warn(`⚠️  [DEV] code OTP pour ${email} : ${code}`);
      }
    }

    return { ok: true, expiresInS: reglages.ttlS };
  },

  /** Étape 2 : Vérification de l'OTP, création de compte complet et ouverture de session. */
  async verifierCode(
    db: PrismaClient,
    params: auth.VerifyOtpSchema, // Type complet du contrat
  ) {
    const email = params.email.toLowerCase();
    const otp = await depot.trouverDernierOtp(db, email);

    if (!otp) throw ERREURS.OTP_EXPIRE();
    // F0.14 (R-O1) — le plafond de saisies vient de `setting`, comme les autres.
    const { maxTentatives } = await parametresOtp(db);
    if (otp.attempts >= maxTentatives) throw ERREURS.OTP_TENTATIVES_DEPASSEES();

    if (otp.codeHash !== hashOtp(params.code)) {
      await depot.incrementerTentativeOtp(db, otp.id);
      throw ERREURS.OTP_INVALIDE(maxTentatives - otp.attempts - 1);
    }

    let utilisateur = await depot.trouverParEmail(db, email);
    const estNouveau = !utilisateur;

    // F0.15 (revue B2) — l'ancienne adresse d'une bascule récente reste
    // réservée à son compte tant qu'elle peut être contestée. Vérifié AVANT de
    // consommer le code : le refus ne coûte rien à qui le reçoit.
    if (estNouveau && (await adresseReservee(db, email))) throw ERREURS.EMAIL_INDISPONIBLE();

    await depot.consommerOtp(db, otp.id);

    // ⬇️ Si nouveau compte, on crée TOUT : utilisateur + profil acheteur
    if (!utilisateur) {
      utilisateur = await depot.creerUtilisateur(db, {
        ...params, // On passe toutes les infos
        passwordFingerprint: params.password ? hashMotDePasse(params.password) : null,
      });
      mesurer(EVENEMENTS.compteCree);
    } else {
      // Cas : utilisateur existant, mais il définit son mot de passe ou ses préférences
      if (params.password && !utilisateur.passwordFingerprint) {
        await depot.definirMotDePasse(db, utilisateur.id, hashMotDePasse(params.password));
      }
      if (params.clothingPreferences && params.clothingPreferences.length > 0) {
        await depot.mettreAJourProfilAcheteur(db, utilisateur.id, params.clothingPreferences);
      }
    }

    // F13.7 — les conditions affichées à l'écran de connexion, si ce sont
    // celles en vigueur ; une version périmée (ancienne application) n'est
    // pas enregistrée : elle sera acceptée à la connexion suivante.
    if (
      params.termsVersion === legal.LEGAL_VERSION &&
      (await depot.accepterConditions(db, utilisateur.id, legal.LEGAL_VERSION, new Date()))
    ) {
      await journaliser(db, {
        action: ACTIONS.conditionsAcceptees,
        cibleType: 'utilisateur',
        targetId: utilisateur.id,
        apres: { version: legal.LEGAL_VERSION },
      });
    }

    const ctx = contexte();
    const session = await ouvrirSession(db, {
      userId: utilisateur.id,
      ...(ctx?.ipAddress ? { ipAddress: ctx.ipAddress } : {}),
      ...(ctx?.appareil ? { device: ctx.appareil } : {}),
    });

    await journaliser(db, {
      action: estNouveau ? EMIS[0] : EMIS[1],
      cibleType: 'utilisateur',
      targetId: utilisateur.id,
    });

    // APRÈS l'ouverture : le rattachement n'a de sens qu'avec un compte qui
    // existe et une session qui tient (spéc D5).
    const rattachees = await reprendreInvite(db, params.guestToken, utilisateur.id);

    // F0.3 (RR-9) — un code reçu sur l'adresse du compte prouve que la
    // propriétaire lit encore ses courriels : ses demandes de récupération
    // ouvertes n'ont plus lieu d'être.
    if (!estNouveau) await recuperation.annulerSurConnexion(db, utilisateur.id);

    return {
      // F0.2 — l'ouverture rend désormais LE COUPLE. Les trois champs de
      // rafraîchissement sont optionnels au contrat : un client F0.1 lit
      // `token`, ignore le reste, et rien ne casse (spéc §9).
      token: session.jetonAcces,
      expiresAt: session.expireLe,
      jetonRafraichissement: session.jetonRafraichissement,
      rafraichissementExpireLe: session.rafraichissementExpireLe,
      sessionId: session.sessionId,
      ...(rattachees !== undefined ? { guestReservationsAttached: rattachees } : {}),
      user: {
        id: utilisateur.id,
        email: utilisateur.email,
        firstName: utilisateur.firstName,
        hasPassword: Boolean(utilisateur.passwordFingerprint),
        isNew: estNouveau,
      },
    };
  },

  /**
   * Met à jour le profil de l'utilisateur CONNECTÉ.
   *
   * `userId` vient de la session, jamais du corps de la requête. C'est toute
   * la différence entre « je modifie mon profil » et « je modifie celui de
   * n'importe qui » : un `userId` accepté depuis le corps ferait de cette
   * route une prise de compte en une ligne.
   */
  async mettreAJourProfil(db: PrismaClient, userId: string, champs: auth.UpdateProfileSchema) {
    const utilisateur = await depot.mettreAJourProfil(db, userId, champs);

    await journaliser(db, {
      action: 'profil.modifie',
      cibleType: 'utilisateur',
      targetId: utilisateur.id,
      // Les NOMS des champs, pas leurs valeurs. Un journal d'audit répond à
      // « qui a changé quoi, et quand ». Recopier le téléphone ici en ferait
      // une seconde copie à protéger, sans rien apprendre de plus.
      apres: { champs: Object.keys(champs) },
    });

    return {
      id: utilisateur.id,
      email: utilisateur.email,
      firstName: utilisateur.firstName,
      lastName: utilisateur.lastName,
    };
  },

  /** Connexion classique par Email + Mot de passe. */
  async connexionEmailMotDePasse(
    db: PrismaClient,
    params: { email: string; password: string; guestToken?: string | undefined },
  ) {
    const email = params.email.toLowerCase();
    const utilisateur = await depot.trouverParEmail(db, email);

    if (!utilisateur || !utilisateur.passwordFingerprint) {
      throw ERREURS.IDENTIFIANTS_INCORRECTS();
    }

    const hash = hashMotDePasse(params.password);
    if (hash !== utilisateur.passwordFingerprint) {
      throw ERREURS.IDENTIFIANTS_INCORRECTS();
    }

    const ctx = contexte();
    const session = await ouvrirSession(db, {
      userId: utilisateur.id,
      ...(ctx?.ipAddress ? { ipAddress: ctx.ipAddress } : {}),
      ...(ctx?.appareil ? { device: ctx.appareil } : {}),
    });

    await journaliser(db, {
      action: EMIS[1],
      cibleType: 'utilisateur',
      targetId: utilisateur.id,
    });

    const rattachees = await reprendreInvite(db, params.guestToken, utilisateur.id);

    return {
      token: session.jetonAcces,
      expiresAt: session.expireLe,
      jetonRafraichissement: session.jetonRafraichissement,
      rafraichissementExpireLe: session.rafraichissementExpireLe,
      sessionId: session.sessionId,
      ...(rattachees !== undefined ? { guestReservationsAttached: rattachees } : {}),
      user: {
        id: utilisateur.id,
        email: utilisateur.email,
        firstName: utilisateur.firstName,
        hasPassword: true,
        isNew: false,
      },
    };
  },

  // ═════════════════════════════════════════════════════════════════════════
  // F0.2 — session longue et multi-appareil
  // ═════════════════════════════════════════════════════════════════════════

  /**
   * `POST /identite/rafraichir` — la rotation *(§8.1)*.
   *
   * Le service n'aiguille pas : il TRADUIT. `rafraichirSession` porte la
   * mécanique et rend une union discriminée ; ici on la convertit en erreurs du
   * domaine, et on émet les effets.
   *
   * **Les échecs sont indifférenciés, sauf le rejeu.** `inconnu` et `expiree`
   * rendent tous deux `NON_AUTHENTIFIE` : les distinguer dirait à un attaquant
   * si le secret qu'il présente existe. Seul `REJEU_DETECTE` se démarque, parce
   * qu'il change ce que la personne LIT — un retour muet à la connexion serait
   * pris pour un bug.
   */
  async rafraichir(
    db: PrismaClient,
    params: { readonly jetonRafraichissement: string },
  ): Promise<auth.RefreshResponse> {
    const resultat = await rafraichirSession(db, params.jetonRafraichissement);

    if (!resultat.ok) {
      if (resultat.echec.quoi === 'reutilisation') {
        // L'audit et la mesure portent l'identifiant de session, JAMAIS le
        // secret ni son empreinte (I-2).
        mesurer(EVENEMENTS.sessionReutilisationDetectee, { sessionId: resultat.echec.sessionId });
        await journaliser(db, {
          action: ACTIONS.sessionReutilisationDetectee,
          cibleType: 'session',
          targetId: resultat.echec.sessionId,
          actorId: resultat.echec.userId,
        });
        throw ERREURS.REJEU_DETECTE();
      }
      throw erreursPlateforme.nonAuthentifie();
    }

    mesurer(EVENEMENTS.sessionRafraichie, { sessionId: resultat.secrets.sessionId });
    return {
      token: resultat.secrets.jetonAcces,
      expiresAt: resultat.secrets.expireLe,
      jetonRafraichissement: resultat.secrets.jetonRafraichissement,
      rafraichissementExpireLe: resultat.secrets.rafraichissementExpireLe,
      sessionId: resultat.secrets.sessionId,
    };
  },

  /**
   * `GET /identite/sessions` — la liste des appareils *(§8.2)*.
   *
   * La courante d'abord, puis par dernière activité décroissante. L'ordre n'est
   * pas cosmétique : l'appareil qu'on tient doit être identifiable sans lire.
   *
   * **Aucune adresse IP** *(RG-7)* — elle est conservée en base pour l'audit,
   * jamais rendue. Une IP mobile change tous les jours, n'aide personne à
   * reconnaître son téléphone, et fuit à la première capture d'écran partagée.
   *
   * L'appartenance est lue dans l'identité, jamais dans la requête *(RG-10)*.
   */
  async listerSessions(db: PrismaClient, identite: Identite): Promise<auth.SessionsResponse> {
    const lignes = await depot.listerSessionsVivantes(db, identite.userId);

    const sessions = lignes.map((s) => ({
      id: s.id,
      appareil: s.device ?? 'Appareil inconnu',
      courante: s.id === identite.sessionId,
      derniereActivite: s.lastUsedAt?.getTime() ?? null,
      creeLe: s.createdAt.getTime(),
      expireLe: s.expiresAt.getTime(),
    }));

    sessions.sort((a, b) => {
      if (a.courante !== b.courante) return a.courante ? -1 : 1;
      return (b.derniereActivite ?? 0) - (a.derniereActivite ?? 0);
    });

    return { sessions };
  },

  /**
   * `POST /identite/reverifier` — la preuve d'identité *(§8.3, D10)*.
   *
   * Deux chemins, au choix du compte : le mot de passe s'il en existe un, sinon
   * un code reçu par courriel. `passwordFingerprint` est **nullable** — un
   * compte ouvert par code ou par Google n'en a jamais choisi, et c'est le cas
   * courant, pas l'exception. Exiger un mot de passe aurait mis dehors la
   * majorité des comptes.
   *
   * Échec → `IDENTIFIANTS_INCORRECTS`, **indifférencié** entre un mauvais mot
   * de passe et un mauvais code : c'est un oracle, il ne doit rien apprendre.
   */
  async reverifier(
    db: PrismaClient,
    identite: Identite,
    preuve: auth.ReverifySchema,
  ): Promise<auth.ReverifyResponse> {
    const utilisateur = await db.user.findUniqueOrThrow({
      where: { id: identite.userId },
      select: { email: true, passwordFingerprint: true },
    });

    let prouve = false;

    if ('motDePasse' in preuve) {
      prouve =
        utilisateur.passwordFingerprint !== null &&
        utilisateur.passwordFingerprint === hashMotDePasse(preuve.motDePasse);
    } else {
      const otp = await depot.trouverDernierOtp(db, utilisateur.email);
      if (otp && otp.attempts < auth.OTP_MAX_ATTEMPTS && otp.codeHash === hashOtp(preuve.code)) {
        await depot.consommerOtp(db, otp.id);
        prouve = true;
      } else if (otp) {
        await depot.incrementerTentativeOtp(db, otp.id);
      }
    }

    if (!prouve) throw ERREURS.IDENTIFIANTS_INCORRECTS();

    const confianceJusquA = await marquerReverifiee(db, identite.sessionId);

    mesurer(EVENEMENTS.sessionReverifiee, { sessionId: identite.sessionId });
    // Cette entrée d'audit mérite d'exister : elle répond à « qui a prouvé son
    // identité, quand, et depuis quel appareil » — la première question qu'on
    // posera après une coupure contestée.
    await journaliser(db, {
      action: ACTIONS.sessionReverifiee,
      cibleType: 'session',
      targetId: identite.sessionId,
      actorId: identite.userId,
    });

    return { confianceJusquA };
  },

  /**
   * `DELETE /identite/sessions/:id` — couper un appareil *(§8.4)*.
   *
   * **404 et non 403** si la session appartient à quelqu'un d'autre : un 403
   * confirmerait que l'identifiant existe.
   *
   * Naturellement idempotente — couper un appareil déjà coupé rend le même
   * résultat. D'où l'absence de clé d'idempotence : celle-ci est réservée aux
   * opérations à effet NON REJOUABLE, un courriel envoyé, un paiement.
   *
   * **Couper sa propre session EST la déconnexion.** Pas de route dédiée.
   */
  async couperAppareil(db: PrismaClient, identite: Identite, sessionId: string): Promise<void> {
    const cible = await db.session.findUnique({
      where: { id: sessionId },
      select: { userId: true },
    });
    if (!cible || cible.userId !== identite.userId) throw erreursPlateforme.introuvable();

    await revoquerSession(db, sessionId, 'utilisateur');

    mesurer(EVENEMENTS.sessionRevoquee, { sessionId });
    await journaliser(db, {
      action: ACTIONS.sessionRevoquee,
      cibleType: 'session',
      targetId: sessionId,
      actorId: identite.userId,
    });
  },

  /**
   * `POST /identite/deconnexion` — la session de cet appareil, coupée.
   *
   * Les jetons d'accès et de rafraîchissement tombent avec elle (la jointure,
   * I-9), et l'envoi push ne vise plus l'appareil (D4 : session révoquée).
   * Rejouée, elle ne trouve plus de session : le 401 vient avant.
   */
  async seDeconnecter(db: PrismaClient, identite: Identite): Promise<void> {
    await revoquerSession(db, identite.sessionId, 'deconnexion');
    mesurer(EVENEMENTS.sessionRevoquee, { sessionId: identite.sessionId });
    await journaliser(db, {
      action: ACTIONS.sessionRevoquee,
      cibleType: 'session',
      targetId: identite.sessionId,
      actorId: identite.userId,
    });
  },

  /**
   * `DELETE /identite/sessions` — tout déconnecter sauf ici *(§8.5, RG-8)*.
   *
   * Une seule écriture ; les jetons d'accès tombent par la jointure,
   * immédiatement et **sans écriture sur `access_token`** *(I-9)*.
   *
   * Rend le nombre coupé parce que l'écran l'annonce — sans lui, le bouton ne
   * donne aucun retour visible quand il n'y avait rien à couper.
   */
  async couperLesAutresAppareils(
    db: PrismaClient,
    identite: Identite,
  ): Promise<auth.RevokeAllResponse> {
    const revoquees = await revoquerToutesLesSessions(db, identite.userId, {
      saufSessionId: identite.sessionId,
      motif: 'partout',
    });

    mesurer(EVENEMENTS.sessionRevoquee, { revoquees });
    await journaliser(db, {
      action: ACTIONS.sessionsToutesRevoquees,
      cibleType: 'utilisateur',
      targetId: identite.userId,
      actorId: identite.userId,
      apres: { revoquees },
    });

    return { revoquees };
  },
} as const;
