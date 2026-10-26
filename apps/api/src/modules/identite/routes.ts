/**
 * Identite — route declarations
 *
 * Zod validation from `@jp/contracts`. **No business logic here** :
 * a route reads the request, calls the service, shapes the response.
 *
 * Writes are wrapped in `executerUneSeuleFois` — RB10. The idempotency
 * key is read ONCE per handler through `lireCleIdempotence`, which also
 * validates its shape ; without that, an ill-formed key would only be
 * caught by the database insert, well past any useful error frontier.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { PrismaClient } from '../../genere/prisma/client.js';
import {
  account,
  auth,
  block,
  HEADERS,
  idempotencyKeySchema,
  guest,
  paginationSchema,
  emailChange,
  phone as contratTelephone,
  profile,
  recovery,
  settings,
  verification as contratVerification,
} from '@jp/contracts';
import { service } from './service.js';
import { Limiteur, REGLES } from '../../plateforme/debit.js';
import { champsFautifs, erreurs } from '../../plateforme/erreurs.js';
import { executerUneSeuleFois } from '../../plateforme/idempotence.js';
import { PUBLIQUE } from '../../plateforme/acces.js';
import { creerSessionInvitee } from '../../plateforme/invite.js';
import { exigerIdentite, fenetreConfianceOuverte, type Identite } from '../../plateforme/auth.js';
import { ERREURS } from './erreurs.js';
import { verification, type DependancesVerification } from './verification.js';
import { compte, SuppressionBloquee } from './compte.js';
import { profilAcheteur } from './profil.js';
import { langueCompte } from './langue.js';
import { economieCompte } from './economie.js';
import { blocages } from './blocages.js';
import { recuperation } from './recuperation.js';
import { changementEmail } from './changementEmail.js';
import { telephone } from './telephone.js';
import { FOURNISSEUR_SMS_DEV, type FournisseurSms } from '../notification/index.js';
import {
  delaiLisible,
  empreinteAdresse,
  parametresOtp,
  reglesOtp,
  reseauIp,
} from './parametres-otp.js';
import { recevoirWebhook } from './webhook-didit.js';
import { PRESTATAIRE_ABSENT } from './prestataire/didit.js';
import { EVENEMENTS, journal, mesurer, mesures } from '../../observabilite/index.js';

export const routes = [
  { methode: 'POST', chemin: '/identite/recuperation', quoi: 'Demande de récupération (F0.3)' },
  { methode: 'GET', chemin: '/identite/recuperation/:numero', quoi: 'Suivi d’une demande (F0.3)' },
  {
    methode: 'POST',
    chemin: '/identite/recuperation/:numero/code',
    quoi: 'Code à la nouvelle adresse (F0.3)',
  },
  {
    methode: 'POST',
    chemin: '/identite/recuperation/:numero/confirmer',
    quoi: 'Confirmation : l’adresse du compte change (F0.3)',
  },
  {
    methode: 'GET',
    chemin: '/moi/email/changement',
    quoi: 'Mon changement d’adresse en cours (F0.15)',
  },
  {
    methode: 'POST',
    chemin: '/moi/email/changement',
    quoi: 'Commencer un changement d’adresse : code à l’ancienne (F0.15)',
  },
  {
    methode: 'POST',
    chemin: '/moi/email/changement/ancienne',
    quoi: 'Code de l’ancienne adresse (F0.15)',
  },
  {
    methode: 'POST',
    chemin: '/moi/email/changement/nouvelle',
    quoi: 'Nouvelle adresse : code à la nouvelle (F0.15)',
  },
  {
    methode: 'POST',
    chemin: '/moi/email/changement/confirmer',
    quoi: 'Code de la nouvelle adresse : la bascule (F0.15)',
  },
  {
    methode: 'POST',
    chemin: '/identite/email/contester',
    quoi: 'Contester un changement d’adresse depuis l’ancienne (F0.15)',
  },
  { methode: 'GET', chemin: '/moi/telephone', quoi: 'Mon téléphone de livraison (F0.16)' },
  {
    methode: 'POST',
    chemin: '/moi/telephone',
    quoi: 'Donner mon numéro : code par SMS (F0.16)',
  },
  { methode: 'POST', chemin: '/moi/telephone/verifier', quoi: 'Vérifier mon numéro (F0.16)' },
  { methode: 'PUT', chemin: '/moi/blocages/:userId', quoi: 'Bloquer une personne (F0.12)' },
  {
    methode: 'DELETE',
    chemin: '/moi/blocages/:userId',
    quoi: 'Débloquer une personne (F0.12)',
  },
  { methode: 'GET', chemin: '/moi/blocages', quoi: 'Les personnes que j’ai bloquées (F0.12)' },
  {
    methode: 'POST',
    chemin: '/invites',
    quoi: 'Session invitée pour réserver avant l’inscription (F0.10)',
  },
  {
    methode: 'POST',
    chemin: '/identite/otp/emettre',
    quoi: 'Demande d’envoi d’un code OTP à 6 chiffres',
  },
  {
    methode: 'POST',
    chemin: '/identite/otp/verifier',
    quoi: 'Vérification du code OTP et ouverture de session complète',
  },
  {
    methode: 'POST',
    chemin: '/identite/connexion',
    quoi: 'Connexion classique par email et mot de passe',
  },
  {
    methode: 'PATCH',
    chemin: '/identite/profil',
    quoi: 'Mise à jour du profil de l’utilisateur connecté',
  },
  {
    methode: 'POST',
    chemin: '/identite/rafraichir',
    quoi: 'Rotation du jeton de rafraîchissement (F0.2)',
  },
  {
    methode: 'POST',
    chemin: '/identite/reverifier',
    quoi: 'Preuve d’identité récente — ouvre dix minutes de confiance (F0.2)',
  },
  {
    methode: 'GET',
    chemin: '/identite/sessions',
    quoi: 'Les appareils connectés du compte (F0.2)',
  },
  {
    methode: 'DELETE',
    chemin: '/identite/sessions/:id',
    quoi: 'Couper un appareil (F0.2)',
  },
  {
    methode: 'DELETE',
    chemin: '/identite/sessions',
    quoi: 'Couper tous les autres appareils (F0.2)',
  },
  {
    methode: 'POST',
    chemin: auth.LOGOUT_PATH,
    quoi: 'Se déconnecter : la session de cet appareil est coupée',
  },
  {
    methode: 'POST',
    chemin: contratVerification.PATHS.deposer,
    quoi: 'Déposer le dossier de vérification boutique (F0.6)',
  },
  {
    methode: 'GET',
    chemin: contratVerification.PATHS.statut,
    quoi: 'Suivre le dossier de vérification boutique (F0.6)',
  },
  {
    methode: 'POST',
    chemin: contratVerification.PATHS.tentative,
    quoi: 'Reprendre ou recommencer la vérification (F0.6)',
  },
  {
    methode: 'GET',
    chemin: account.PATHS.compte,
    quoi: 'État du compte, conséquences, blocages (F0.11)',
  },
  { methode: 'POST', chemin: account.PATHS.desactivation, quoi: 'Désactiver son compte (F0.11)' },
  { methode: 'POST', chemin: account.PATHS.reactivation, quoi: 'Réactiver son compte (F0.11)' },
  {
    methode: 'POST',
    chemin: account.PATHS.suppression,
    quoi: 'Demander la suppression — 30 jours pour annuler (F0.11)',
  },
  { methode: 'DELETE', chemin: account.PATHS.suppression, quoi: 'Annuler la suppression (F0.11)' },
  { methode: 'GET', chemin: profile.PATHS.profil, quoi: 'Le profil acheteur (F0.5)' },
  {
    methode: 'PUT',
    chemin: profile.PATHS.profil,
    quoi: 'Remplacer le profil acheteur — tailles, budget, styles (F0.5)',
  },
  {
    methode: 'PUT',
    chemin: settings.PATHS.langue,
    quoi: 'Choisir la langue du compte — notifications, factures (F0.8)',
  },
  {
    methode: 'PUT',
    chemin: settings.PATHS.economie,
    quoi: 'Copier sur le compte le mode économie de données de l’appareil (F0.9)',
  },
  {
    methode: 'POST',
    chemin: '/prestataires/didit/webhook',
    quoi: 'Signal de changement de statut du prestataire de vérification (F0.6)',
  },
] as const;

/**
 * Ce que les routes de vérification reçoivent de `main.ts` *(F0.6)*.
 *
 * **Injecté, jamais importé** : la route du webhook empile un travail, mais le
 * module ne connaît pas BullMQ — `empiler` est une fonction. C'est ce qui rend
 * la route testable sans Redis, et ce qui garde `jobs/` hors des modules.
 */
export interface OptionsVerification {
  readonly deps: DependancesVerification;
  /** `null` : pas de secret configuré, tout webhook est refusé en 401. */
  readonly webhook: { readonly secret: string; readonly environnement: 'live' | 'sandbox' } | null;
  readonly empiler: (sessionId: string, eventId: string | null) => Promise<void>;
  /** Secondes Unix, injectables pour éprouver la fenêtre de 300 s. */
  readonly horlogeS?: () => number;
}

/** Sans configuration : 503 au dépôt, 401 au webhook. Un poste de dev démarre quand même. */
const VERIFICATION_ABSENTE: OptionsVerification = {
  deps: { prestataire: PRESTATAIRE_ABSENT, poivre: '' },
  webhook: null,
  empiler: async () => {},
};

/**
 * Read and validate the Idempotency-Key header.
 *
 * Read here rather than inside the handler because the check is uniform
 * across every write route in this module, and duplicating the raw header
 * access is exactly how "one route forgot to validate" happens.
 *
 * Fastify lowercases incoming header names — hence `.toLowerCase()` on the
 * contract constant. Reading `req.headers['Idempotency-Key']` directly would
 * silently return `undefined` on a properly-set header and look like a
 * missing key.
 */
function lireCleIdempotence(req: FastifyRequest): string {
  const brut = req.headers[HEADERS.idempotency.toLowerCase()];
  const cle = typeof brut === 'string' ? brut : undefined;
  const parse = idempotencyKeySchema.safeParse(cle);
  if (!parse.success) throw erreurs.cleIdempotenceManquante();
  return parse.data;
}

export function enregistrerRoutes(
  app: FastifyInstance,
  db: PrismaClient,
  optionsVerification: OptionsVerification = VERIFICATION_ABSENTE,
  /**
   * F0.14 (D2) — injecté par `main.ts` : sur Redis en production, pour que
   * toutes les instances de l'API partagent les mêmes compteurs. Défaut en
   * mémoire : tests et développement.
   */
  limiteur: Limiteur = new Limiteur(),
  /** F0.16 (D3) — le fournisseur SMS. Défaut : celui de développement, qui n'envoie rien. */
  sms: FournisseurSms = FOURNISSEUR_SMS_DEV,
) {
  enregistrerRoutesVerification(app, db, limiteur, optionsVerification);
  enregistrerRoutesCompte(app, db, limiteur);
  enregistrerRoutesProfil(app, db, limiteur);
  enregistrerRoutesReglages(app, db, limiteur);
  enregistrerRoutesInvite(app, db, limiteur);
  enregistrerRoutesBlocages(app, db, limiteur);
  enregistrerRoutesRecuperation(app, db, limiteur);
  enregistrerRoutesChangementEmail(app, db, limiteur);
  enregistrerRoutesTelephone(app, db, limiteur, sms);

  // 1. Send an OTP
  app.post('/identite/otp/emettre', PUBLIQUE, async (req, reply) => {
    // The key is read BEFORE Zod validation of the body. A missing key is a
    // client-side defect (the client library forgot to set the header) and
    // should surface as such — not be masked by a body validation error that
    // happens to trip first.
    const cle = lireCleIdempotence(req);

    const resultat = await executerUneSeuleFois(
      db,
      { cle, methode: 'POST', chemin: '/identite/otp/emettre', corps: req.body },
      async () => {
        // Everything below runs AT MOST ONCE per (key, body-fingerprint).
        //
        // The rate-limiter lives INSIDE the callback : a legitimate transport
        // replay (retry after a broken response) reuses the SAME idempotency
        // key ; it must not consume the user's quota a second time. The
        // fingerprint check already refuses a replay with different content,
        // so a real "second attempt from the user" (new key) still hits the
        // limiter through this same code path.
        const parse = auth.requestOtpSchema.safeParse(req.body);
        if (!parse.success) throw erreurs.requeteInvalide();

        const donnees = {
          email: parse.data.email,
          purpose: parse.data.purpose ?? ('signup' as const),
        };

        // F0.14 — les quatre barrières, tout ou rien, dans l'ordre IP → jour →
        // heure → minute (RD-2). APRÈS la validation du corps : une adresse
        // mal formée n'use aucun quota. Le refus sort en 429 avec
        // `Retry-After` et un délai lisible (RD-3).
        const reglages = await parametresOtp(db);
        const verdict = await limiteur.consommer(
          reglesOtp(reglages, donnees.email, req.ip || 'inconnue'),
        );
        if (!verdict.autorise) {
          mesurer(EVENEMENTS.otpDebitDepasse, { portee: verdict.refusePar });
          reply.header('retry-after', String(verdict.attendreS));
          throw ERREURS.OTP_DEBIT_DEPASSE(delaiLisible(verdict.attendreS));
        }

        const corps = await service.demanderCode(db, donnees);
        return { status: 202, corps };
      },
    );

    reply.code(resultat.status);
    return resultat.corps;
  });

  // 2. Verify OTP and create full account
  // 2. Verify OTP and create full account
  app.post('/identite/otp/verifier', PUBLIQUE, async (req, reply) => {
    const cle = lireCleIdempotence(req);

    const resultat = await executerUneSeuleFois(
      db,
      { cle, methode: 'POST', chemin: '/identite/otp/verifier', corps: req.body },
      async () => {
        const parse = auth.verifyOtpSchema.safeParse(req.body);
        if (!parse.success) throw erreurs.requeteInvalide();

        const cleLimiteur = `otp-verif:${parse.data.email}`;
        const verdict = await limiteur.verifier(cleLimiteur, { max: 5, fenetreMs: 600_000 });
        if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);

        const corps = await service.verifierCode(db, parse.data);
        return { status: 200, corps };
      },
    );

    reply.code(resultat.status);
    return resultat.corps;
  });
  // 3. Password sign-in
  app.post('/identite/connexion', PUBLIQUE, async (req, reply) => {
    const resultat = auth.emailLoginSchema.safeParse(req.body);
    if (!resultat.success) throw erreurs.requeteInvalide();

    const reponse = await service.connexionEmailMotDePasse(db, resultat.data);
    return reply.code(200).send(reponse);
  });

  // 4. Update the signed-in user's profile
  app.patch('/identite/profil', async (req, reply) => {
    // L'authentification AVANT tout le reste. Une requête sans jeton valide
    // n'a pas à consommer de clé d'idempotence ni de quota.
    const identite = exigerIdentite(req.identite);
    const cle = lireCleIdempotence(req);

    const resultat = await executerUneSeuleFois(
      db,
      { cle, methode: 'PATCH', chemin: '/identite/profil', corps: req.body },
      async () => {
        const parse = auth.updateProfileSchema.safeParse(req.body);
        if (!parse.success) throw erreurs.requeteInvalide();

        // Le quota porte sur l'UTILISATEUR, pas sur l'email : ici on sait qui
        // parle. C'est plus juste — deux personnes derrière la même adresse IP
        // ne se pénalisent pas l'une l'autre.
        const verdict = await limiteur.verifier(`profil:${identite.userId}`, REGLES.ecriture);
        if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);

        const corps = await service.mettreAJourProfil(db, identite.userId, parse.data);
        return { status: 200, corps };
      },
    );

    reply.code(resultat.status);
    return resultat.corps;
  });

  // ═════════════════════════════════════════════════════════════════════════
  // F0.2 — session longue et multi-appareil
  //
  // AUCUNE de ces routes ne passe par `executerUneSeuleFois` (invariant I-7).
  // Trois raisons, et la première suffit : elle écrit la RÉPONSE EN CLAIR en
  // base pour 24 h, dans une table que rien ne purge — donc le secret. Elle
  // rend aussi 409 sur deux requêtes simultanées de même clé, ce qui
  // transformerait une concurrence bénigne en déconnexion. Et la grâce de 60 s
  // fait déjà ce travail, sur le bon critère : le jeton présenté, pas une clé
  // que le client fabrique.
  // ═════════════════════════════════════════════════════════════════════════

  // 5. Rotation du jeton de rafraîchissement
  app.post('/identite/rafraichir', PUBLIQUE, async (req, reply) => {
    // ── Premier compteur : par ADRESSE IP, AVANT toute recherche en base ────
    //
    // Il garde la base elle-même : sans lui, une recherche par empreinte est
    // déclenchable à volonté par n'importe qui. Tolérant au NAT et aux
    // cybercafés — d'où un plafond large. Un client sain fait quatre rotations
    // par heure.
    const ip = req.ip || 'inconnue';
    const parIp = await limiteur.verifier(`rafraichir-ip:${ip}`, { max: 60, fenetreMs: 600_000 });
    if (!parIp.autorise) throw erreurs.debitDepasse(`${parIp.attendreS}s`);

    const parse = auth.refreshSchema.safeParse(req.body);
    // Un jeton mal formé rend 401 INDIFFÉRENCIÉ, pas 400 : la spéc §5.1 range
    // « mal formé » et « secret inconnu » dans la même issue. Un 400 dirait à
    // un attaquant que sa chaîne n'a même pas la bonne forme.
    if (!parse.success) throw erreurs.nonAuthentifie();

    const reponse = await service.rafraichir(db, parse.data);

    // ── Second compteur : par SESSION, APRÈS authentification ───────────────
    //
    // Il garde le compte. Placé ici, il ne peut pas être déclenché par un
    // inconnu — on ne connaît la session qu'une fois le secret authentifié.
    const parSession = await limiteur.verifier(`rafraichir-session:${reponse.sessionId}`, {
      max: 20,
      fenetreMs: 600_000,
    });
    if (!parSession.autorise) throw erreurs.debitDepasse(`${parSession.attendreS}s`);

    return reply.code(200).send(reponse);
  });

  // 6. Preuve d'identité — ouvre la fenêtre de confiance (R-C17, D10)
  app.post('/identite/reverifier', async (req, reply) => {
    const identite = exigerIdentite(req.identite);

    // Plus strict que l'écriture ordinaire : c'est un ORACLE À MOT DE PASSE,
    // il ne doit pas pouvoir être interrogé en boucle.
    const verdict = await limiteur.verifier(`reverifier:${identite.userId}`, {
      max: 5,
      fenetreMs: 600_000,
    });
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);

    const parse = auth.reverifySchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide();

    const reponse = await service.reverifier(db, identite, parse.data);
    return reply.code(200).send(reponse);
  });

  // 7. Les appareils connectés
  app.get('/identite/sessions', async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const reponse = await service.listerSessions(db, identite);
    return reply.code(200).send(reponse);
  });

  // 8. Couper UN appareil
  app.delete('/identite/sessions/:id', async (req, reply) => {
    const identite = exigerIdentite(req.identite);

    const parse = auth.sessionIdParamSchema.safeParse(req.params);
    // 404 et non 400 : un identifiant mal formé ne doit pas se distinguer d'un
    // identifiant qui n'existe pas. Les deux réponses disent « rien à voir ici ».
    if (!parse.success) throw erreurs.introuvable();

    await exigerFenetreDeConfiance(db, identite);
    await service.couperAppareil(db, identite, parse.data.id);
    return reply.code(204).send();
  });

  // 8 bis. Se déconnecter — couper la session de CET appareil. Sans preuve
  // d'identité récente : quitter sa propre session ne donne rien à un voleur,
  // et l'exiger empêcherait de se déconnecter d'un téléphone prêté.
  app.post(auth.LOGOUT_PATH, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    await service.seDeconnecter(db, identite);
    return reply.code(204).send();
  });

  // 9. Couper TOUS LES AUTRES appareils (RG-8)
  app.delete('/identite/sessions', async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    await exigerFenetreDeConfiance(db, identite);
    const reponse = await service.couperLesAutresAppareils(db, identite);
    return reply.code(200).send(reponse);
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// F0.6 — vérification boutique
//
// **Aucune de ces routes ne passe par `executerUneSeuleFois`.** Cette mécanique
// écrit la RÉPONSE en base pour 24 h — or la réponse du dépôt porte l'URL du
// prestataire, un droit au porteur que rien ne doit conserver (§3.2). Et elle
// n'apporte rien ici : la création de session est idempotente par
// `vendor_data` (D5), la tentative par `provider_session_id`, et le dossier par
// un verrou consultatif. Deux appuis donnent le même dossier et la même URL.
// La clé d'idempotence envoyée par le client est donc acceptée, et ignorée.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Cinq dépôts ou reprises par minute et par personne. Chacun crée une session
 * chez le prestataire, qui facture et limite : le débit d'écriture ordinaire
 * (soixante par minute) laisserait un client en boucle vider le quota du compte.
 */
const DEBIT_VERIFICATION = { max: 5, fenetreMs: 60_000 } as const;

function enregistrerRoutesVerification(
  app: FastifyInstance,
  db: PrismaClient,
  limiteur: Limiteur,
  o: OptionsVerification,
) {
  // 10. Déposer
  app.post(contratVerification.PATHS.deposer, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const verdict = await limiteur.verifier(`verification:${identite.userId}`, DEBIT_VERIFICATION);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);

    const parse = contratVerification.DepositRequestSchema.safeParse(req.body);
    if (!parse.success) {
      // Le numéro a son propre message : c'est la faute la plus fréquente, et
      // « une information manque » ne dit pas laquelle.
      const surMsisdn = parse.error.issues.some((i) => i.path[0] === 'msisdn');
      throw surMsisdn ? ERREURS.MSISDN_INVALIDE() : erreurs.requeteInvalide();
    }
    const corps = await verification.deposer(db, o.deps, identite.userId, parse.data);
    return reply.code(201).send(corps);
  });

  // 11. Suivre
  app.get(contratVerification.PATHS.statut, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await verification.statut(db, identite.userId));
  });

  // 12. Reprendre ou recommencer
  app.post(contratVerification.PATHS.tentative, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const verdict = await limiteur.verifier(`verification:${identite.userId}`, DEBIT_VERIFICATION);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    return reply.code(201).send(await verification.tenter(db, o.deps, identite.userId));
  });

  // 13. Le webhook du prestataire — public, hors session (§5.1)
  //
  // Dans un contexte Fastify ENCAPSULÉ : l'analyseur qui garde les octets
  // bruts ne vaut que pour cette route. Global, il conserverait une copie brute
  // de tous les corps de l'API — y compris ceux qui portent un mot de passe.
  void app.register(async (portee) => {
    portee.removeAllContentTypeParsers();
    portee.addContentTypeParser('*', { parseAs: 'buffer' }, (_req, corps, fini) => {
      fini(null, corps);
    });

    portee.post('/prestataires/didit/webhook', PUBLIQUE, async (req, reply) => {
      // Sous débit, par adresse, AVANT le calcul d'un HMAC : sans lui, la
      // route est un moyen de faire travailler le serveur à volonté.
      const parIp = await limiteur.verifier(`didit-webhook:${req.ip || 'inconnue'}`, {
        max: 120,
        fenetreMs: 60_000,
      });
      if (!parIp.autorise) throw erreurs.debitDepasse(`${parIp.attendreS}s`);

      if (o.webhook === null) {
        mesures.compter('verification.webhook.rejete.non_configure');
        return reply.code(401).send({ recu: false });
      }
      const brut = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const issue = recevoirWebhook({
        brut,
        entetes: req.headers,
        secret: o.webhook.secret,
        environnement: o.webhook.environnement,
        maintenantS: (o.horlogeS ?? (() => Math.floor(Date.now() / 1000)))(),
      });

      if (issue.code === 401) {
        mesures.compter(`verification.webhook.rejete.${issue.raison}`);
        // Sans détail : dire LEQUEL des contrôles a échoué aiderait à forger.
        return reply.code(401).send({ recu: false });
      }
      if (issue.code === 400) return reply.code(400).send({ recu: false });
      if (issue.effet === 'ignore') {
        journal('info', 'verification: webhook acquitté sans effet', { pourquoi: issue.pourquoi });
        return reply.code(200).send({ recu: true });
      }
      // Rien d'autre : ni base, ni appel sortant. Didit coupe à 5 s.
      await o.empiler(issue.sessionId, issue.eventId);
      mesures.compter('verification.webhook.recu');
      return reply.code(200).send({ recu: true });
    });
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// F0.11 — le compte
//
// Pas d'`executerUneSeuleFois` non plus : chaque geste est idempotent par
// l'état (désactiver un compte désactivé, redemander une suppression déjà
// programmée ne change rien), et la clé ne protégerait que d'un double envoi
// qui ne fait déjà rien.
// ═══════════════════════════════════════════════════════════════════════════

function enregistrerRoutesCompte(app: FastifyInstance, db: PrismaClient, limiteur: Limiteur) {
  app.get(account.PATHS.compte, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await compte.etat(db, identite.userId));
  });

  app.post(account.PATHS.desactivation, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await compte.desactiver(db, identite.userId));
  });

  app.post(account.PATHS.reactivation, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await compte.reactiver(db, identite.userId));
  });

  app.post(account.PATHS.suppression, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    // Débit strict : c'est le geste le plus lourd du produit.
    const verdict = await limiteur.verifier(`suppression:${identite.userId}`, {
      max: 5,
      fenetreMs: 600_000,
    });
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const parse = account.DeletionRequestSchema.safeParse(req.body);
    if (!parse.success) throw ERREURS.CONFIRMATION_INVALIDE();
    // R-C17 : une session volée ne doit pas suffire à effacer un compte. Le
    // mot est vérifié AVANT, pour qu'une faute de frappe ne coûte pas une
    // preuve d'identité.
    if (!account.confirmationValide(parse.data.confirmation)) throw ERREURS.CONFIRMATION_INVALIDE();
    await exigerFenetreDeConfiance(db, identite);
    try {
      return reply
        .code(202)
        .send(await compte.demanderSuppression(db, identite.userId, parse.data));
    } catch (e) {
      if (e instanceof SuppressionBloquee) {
        const langue = req.contexte?.language ?? 'fr';
        return reply.code(409).send({
          ...ERREURS.SUPPRESSION_BLOQUEE().versReponse(langue, req.contexte?.correlation),
          blocages: e.blocages,
        });
      }
      throw e;
    }
  });

  app.delete(account.PATHS.suppression, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await compte.annulerSuppression(db, identite.userId));
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// F0.5 — le profil acheteur
//
// Pas d'`executerUneSeuleFois` : `PUT` remplace le profil entier, il est
// idempotent par nature — rejouer le même formulaire écrit la même ligne
// (spec F0.5 §5). Une clé stockée ne protégerait de rien.
// ═══════════════════════════════════════════════════════════════════════════

function enregistrerRoutesProfil(app: FastifyInstance, db: PrismaClient, limiteur: Limiteur) {
  app.get(profile.PATHS.profil, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await profilAcheteur.lire(db, identite.userId));
  });

  app.put(profile.PATHS.profil, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const verdict = await limiteur.verifier(`profil-acheteur:${identite.userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    // `champs` nomme ce qui est refusé : l'écran défile jusqu'à la section.
    const parse = profile.BuyerProfileSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply.code(200).send(await profilAcheteur.remplacer(db, identite.userId, parse.data));
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// F0.8, F0.9 — les réglages du compte : langue, économie de données
// ═══════════════════════════════════════════════════════════════════════════

function enregistrerRoutesReglages(app: FastifyInstance, db: PrismaClient, limiteur: Limiteur) {
  app.put(settings.PATHS.langue, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const verdict = await limiteur.verifier(`langue:${identite.userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const parse = settings.LanguageRequestSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply.code(200).send(await langueCompte.definir(db, identite.userId, parse.data.langue));
  });
  // F0.9 — même câblage que la langue : identité, débit, schéma strict.
  app.put(settings.PATHS.economie, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const verdict = await limiteur.verifier(`economie:${identite.userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const parse = settings.DataSaverRequestSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply
      .code(200)
      .send(await economieCompte.definir(db, identite.userId, parse.data.actif));
  });
}

/**
 * F0.12 — `/moi/blocages`. Le `blocker_id` vient TOUJOURS de la session
 * (D1) : l'adresse ne porte que la personne bloquée.
 *
 * Aucune n'est déclarée ouverte : la liste blanche (F0.10) les ferme sans
 * rien écrire ; `exigerIdentite` donne l'identité typée.
 */
function enregistrerRoutesBlocages(app: FastifyInstance, db: PrismaClient, limiteur: Limiteur) {
  const cible = (req: FastifyRequest) => {
    const parse = block.BlockParamsSchema.safeParse(req.params);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return parse.data.userId;
  };

  app.put(block.PATHS.blocage, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const verdict = await limiteur.verifier(`blocage:${identite.userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const corps = await blocages.bloquer(db, identite.userId, cible(req));
    mesurer(EVENEMENTS.blocagePose);
    return reply.code(200).send(corps);
  });

  app.delete(block.PATHS.blocage, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const verdict = await limiteur.verifier(`blocage:${identite.userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    await blocages.debloquer(db, identite.userId, cible(req));
    mesurer(EVENEMENTS.blocageRetire);
    return reply.code(204).send();
  });

  app.get(block.PATHS.blocages, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const verdict = await limiteur.verifier(`blocages:${identite.userId}`, REGLES.lecture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const parse = paginationSchema.safeParse(req.query);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply.code(200).send(await blocages.lister(db, identite.userId, parse.data));
  });
}

/** F0.3 (D5) — les plafonds de `POST /identite/recuperation`. */
export const PLAFONDS_RECUPERATION = {
  ip: { max: 5, fenetreMs: 3_600_000 },
  adresse: { max: 3, fenetreMs: 86_400_000 },
} as const;

/**
 * F0.3 — `/identite/recuperation`. Toutes PUBLIQUES : la personne n'a plus de
 * session. Ce qui protège : le débit, l'échéance d'une heure (RR-4), et le
 * code envoyé à la nouvelle adresse (RR-7).
 */
function enregistrerRoutesRecuperation(app: FastifyInstance, db: PrismaClient, limiteur: Limiteur) {
  const dossier = (req: FastifyRequest) => {
    const parse = recovery.RecoveryParamsSchema.safeParse(req.params);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return parse.data.numero;
  };
  const refuser = (reply: { header: (k: string, v: string) => unknown }, attendreS: number) => {
    reply.header('retry-after', String(attendreS));
    return erreurs.debitDepasse(delaiLisible(attendreS));
  };

  app.post(recovery.PATHS.recuperation, PUBLIQUE, async (req, reply) => {
    const parse = recovery.RecoveryRequestSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    const verdict = await limiteur.consommer([
      {
        nom: 'ip',
        cle: `recuperation:ip:${reseauIp(req.ip || 'inconnue')}`,
        regle: PLAFONDS_RECUPERATION.ip,
      },
      {
        nom: 'adresse',
        cle: `recuperation:adresse:${empreinteAdresse(parse.data.oldEmail)}`,
        regle: PLAFONDS_RECUPERATION.adresse,
      },
    ]);
    if (!verdict.autorise) throw refuser(reply, verdict.attendreS);
    return reply.code(202).send(await recuperation.demander(db, parse.data));
  });

  app.get(recovery.PATHS.dossier, PUBLIQUE, async (req, reply) => {
    const numero = dossier(req);
    const verdict = await limiteur.verifier(
      `recuperation-lecture:${reseauIp(req.ip || 'inconnue')}`,
      REGLES.lecture,
    );
    if (!verdict.autorise) throw refuser(reply, verdict.attendreS);
    return reply.code(200).send(await recuperation.lire(db, numero, req.contexte.language));
  });

  app.post(recovery.PATHS.code, PUBLIQUE, async (req, reply) => {
    const numero = dossier(req);
    // Le même débit qu'un code ordinaire (F0.14), porté par le dossier.
    const verdict = await limiteur.consommer([
      { nom: 'minute', cle: `recuperation-code:${numero}`, regle: { max: 1, fenetreMs: 60_000 } },
      {
        nom: 'heure',
        cle: `recuperation-code-h:${numero}`,
        regle: { max: 5, fenetreMs: 3_600_000 },
      },
    ]);
    if (!verdict.autorise) throw refuser(reply, verdict.attendreS);
    return reply.code(202).send(await recuperation.envoyerCode(db, numero));
  });

  app.post(recovery.PATHS.confirmer, PUBLIQUE, async (req, reply) => {
    const numero = dossier(req);
    const parse = recovery.RecoveryConfirmSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    const verdict = await limiteur.verifier(`recuperation-confirmer:${numero}`, {
      max: 5,
      fenetreMs: 600_000,
    });
    if (!verdict.autorise) throw refuser(reply, verdict.attendreS);
    return reply.code(200).send(await recuperation.confirmer(db, numero, parse.data.code));
  });
}

/**
 * F0.15 (D8) — les plafonds du changement d'adresse. Un code part à chaque
 * démarrage et à chaque nouvelle adresse : même débit qu'un code ordinaire
 * (F0.14), par compte. Saisir un code : 5 par 10 minutes, en plus du plafond
 * de saisies par code. Contester : public, par réseau `/24`.
 */
export const PLAFONDS_CHANGEMENT_EMAIL = {
  envoiMinute: { max: 1, fenetreMs: 60_000 },
  envoiHeure: { max: 5, fenetreMs: 3_600_000 },
  saisie: { max: 5, fenetreMs: 600_000 },
  contester: { max: 10, fenetreMs: 3_600_000 },
} as const;

/**
 * F0.15 — `/moi/email/changement` (le compte connecté) et la contestation,
 * publique : elle arrive par un lien de courriel, sans session.
 *
 * Pas d'`executerUneSeuleFois` : chaque pas est gardé par l'état de la
 * demande, relu sous verrou — rejouer un pas déjà fait rend
 * `CHANGEMENT_ABSENT`, jamais un double effet.
 */
function enregistrerRoutesChangementEmail(
  app: FastifyInstance,
  db: PrismaClient,
  limiteur: Limiteur,
) {
  const refuser = (reply: { header: (k: string, v: string) => unknown }, attendreS: number) => {
    reply.header('retry-after', String(attendreS));
    return erreurs.debitDepasse(delaiLisible(attendreS));
  };
  const envoi = async (
    reply: { header: (k: string, v: string) => unknown },
    userId: string,
    quoi: 'debut' | 'nouvelle',
  ) => {
    const verdict = await limiteur.consommer([
      {
        nom: 'minute',
        cle: `changement-email:${quoi}:m:${userId}`,
        regle: PLAFONDS_CHANGEMENT_EMAIL.envoiMinute,
      },
      {
        nom: 'heure',
        cle: `changement-email:${quoi}:h:${userId}`,
        regle: PLAFONDS_CHANGEMENT_EMAIL.envoiHeure,
      },
    ]);
    if (!verdict.autorise) throw refuser(reply, verdict.attendreS);
  };
  const saisie = async (reply: { header: (k: string, v: string) => unknown }, userId: string) => {
    const verdict = await limiteur.verifier(
      `changement-email:saisie:${userId}`,
      PLAFONDS_CHANGEMENT_EMAIL.saisie,
    );
    if (!verdict.autorise) throw refuser(reply, verdict.attendreS);
  };

  app.get(emailChange.PATHS.changement, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await changementEmail.lire(db, identite.userId));
  });

  app.post(emailChange.PATHS.changement, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    await envoi(reply, identite.userId, 'debut');
    return reply.code(202).send(await changementEmail.commencer(db, identite.userId));
  });

  app.post(emailChange.PATHS.ancienne, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const parse = emailChange.EmailChangeCodeSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    await saisie(reply, identite.userId);
    const corps = await changementEmail.verifierAncienne(db, identite.userId, parse.data.code);
    return reply.code(200).send(corps);
  });

  app.post(emailChange.PATHS.nouvelle, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const parse = emailChange.EmailChangeNewSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    await envoi(reply, identite.userId, 'nouvelle');
    const corps = await changementEmail.choisirNouvelle(db, identite.userId, parse.data.newEmail);
    return reply.code(202).send(corps);
  });

  app.post(emailChange.PATHS.confirmer, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const parse = emailChange.EmailChangeCodeSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    await saisie(reply, identite.userId);
    const corps = await changementEmail.confirmer(db, identite.userId, parse.data.code);
    return reply.code(200).send(corps);
  });

  app.post(emailChange.PATHS.contester, PUBLIQUE, async (req, reply) => {
    const parse = emailChange.EmailContestSchema.safeParse(req.body);
    // Un lien mal formé reçoit la réponse d'un lien inconnu : rien à apprendre.
    if (!parse.success) throw ERREURS.CONTESTATION_INVALIDE();
    const verdict = await limiteur.verifier(
      `changement-email:contester:${reseauIp(req.ip || 'inconnue')}`,
      PLAFONDS_CHANGEMENT_EMAIL.contester,
    );
    if (!verdict.autorise) throw refuser(reply, verdict.attendreS);
    return reply.code(200).send(await changementEmail.contester(db, parse.data.token));
  });
}

/**
 * F0.16 (RT-7) — le SMS coûte et peut harceler. Par compte : le débit d'un
 * code courriel (F0.14). Par NUMÉRO, quel que soit le compte : 3 par jour —
 * sinon n'importe qui ferait sonner le téléphone d'un tiers à nos frais.
 */
export const PLAFONDS_TELEPHONE = {
  minute: { max: 1, fenetreMs: 60_000 },
  heure: { max: 5, fenetreMs: 3_600_000 },
  numeroJour: { max: 3, fenetreMs: 86_400_000 },
  saisie: { max: 5, fenetreMs: 600_000 },
} as const;

/** F0.16 — `/moi/telephone`. Rien ici n'est lu par le paiement (R-C16). */
function enregistrerRoutesTelephone(
  app: FastifyInstance,
  db: PrismaClient,
  limiteur: Limiteur,
  sms: FournisseurSms,
) {
  const refuser = (reply: { header: (k: string, v: string) => unknown }, attendreS: number) => {
    reply.header('retry-after', String(attendreS));
    return erreurs.debitDepasse(delaiLisible(attendreS));
  };

  app.get(contratTelephone.PATHS.telephone, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await telephone.lire(db, identite.userId));
  });

  app.post(contratTelephone.PATHS.telephone, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const parse = contratTelephone.PhoneInputSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    const numero = parse.data.phone;
    // RT-6 — un numéro déjà vérifié ne coûte rien : pas de débit consommé.
    const etat = await telephone.lire(db, identite.userId);
    if (!(etat.verified && etat.phone === numero)) {
      const verdict = await limiteur.consommer([
        {
          nom: 'minute',
          cle: `telephone:m:${identite.userId}`,
          regle: PLAFONDS_TELEPHONE.minute,
        },
        { nom: 'heure', cle: `telephone:h:${identite.userId}`, regle: PLAFONDS_TELEPHONE.heure },
        { nom: 'numero', cle: `telephone:numero:${numero}`, regle: PLAFONDS_TELEPHONE.numeroJour },
      ]);
      // Le compte abuse : refus. Le NUMÉRO a reçu ses trois SMS du jour :
      // enregistré quand même, sans SMS (revue, R-C16).
      if (!verdict.autorise && verdict.refusePar !== 'numero') {
        throw refuser(reply, verdict.attendreS);
      }
      if (!verdict.autorise) {
        const corps = await telephone.enregistrer(
          db,
          sms,
          identite.userId,
          numero,
          Date.now(),
          true,
        );
        return reply.code(200).send(corps);
      }
    }
    const corps = await telephone.enregistrer(db, sms, identite.userId, numero);
    return reply.code(corps.expiresInS === null ? 200 : 202).send(corps);
  });

  app.post(contratTelephone.PATHS.verifier, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const parse = contratTelephone.PhoneCodeSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    const verdict = await limiteur.verifier(
      `telephone:saisie:${identite.userId}`,
      PLAFONDS_TELEPHONE.saisie,
    );
    if (!verdict.autorise) throw refuser(reply, verdict.attendreS);
    return reply.code(200).send(await telephone.verifier(db, identite.userId, parse.data.code));
  });
}

/** F0.10 (D7) — les plafonds de `POST /invites`, par heure. */
export const PLAFOND_INVITE_IP = { max: 300, fenetreMs: 3_600_000 } as const;
export const PLAFOND_INVITE_GLOBAL = { max: 5_000, fenetreMs: 3_600_000 } as const;

/**
 * F0.10 — `POST /invites` : la session d'un invité qui appuie sur « Je prends ».
 *
 * Publique par définition — c'est ce qu'on demande quand on n'a pas de compte.
 * Sous débit (D7) : 300 par heure et par adresse, 5 000 par heure en tout.
 * Pas d'`executerUneSeuleFois` : la réponse porte un secret en clair,
 * qu'on n'écrit pas dans la table d'idempotence (même raison que F0.2, I-7) ;
 * un double envoi crée deux sessions, dont une restera inutilisée et expirera.
 */
function enregistrerRoutesInvite(app: FastifyInstance, db: PrismaClient, limiteur: Limiteur) {
  app.post(guest.PATHS.invites, PUBLIQUE, async (req, reply) => {
    // Deux compteurs (D7). Par adresse, LARGE : les opérateurs mobiles font
    // sortir des milliers d'abonnés par une même adresse publique (CGNAT) ;
    // un plafond serré refuserait le « Je prends » de la 21e cliente de
    // l'heure — la conversion que RI-3 protège. Global, pour que l'adresse
    // (lue derrière `trustProxy`) ne soit pas la seule barrière.
    const parIp = await limiteur.verifier(`invite-ip:${req.ip || 'inconnue'}`, PLAFOND_INVITE_IP);
    if (!parIp.autorise) throw erreurs.debitDepasse(`${parIp.attendreS}s`);
    const global = await limiteur.verifier('invite-global', PLAFOND_INVITE_GLOBAL);
    if (!global.autorise) throw erreurs.debitDepasse(`${global.attendreS}s`);
    const { jeton, expireLe } = await creerSessionInvitee(db);
    mesurer(EVENEMENTS.inviteCreee);
    return reply.code(201).send({ guestToken: jeton, expiresAt: expireLe });
  });
}

/**
 * Exige une preuve d'identité récente avant de couper *(R-C17, D10)*.
 *
 * **Elle garde la coupure d'UN SEUL appareil autant que « tout déconnecter »**,
 * et ce n'est pas de la symétrie décorative : sans elle, un voleur détenant une
 * session couperait la propriétaire ligne par ligne et arriverait exactement au
 * même résultat.
 *
 * 403 et non 401 — le compte EST authentifié. Un 401 renverrait le client à
 * l'écran de connexion et lui ferait perdre sa session ; il manque une preuve
 * supplémentaire, pas une session. Le client traduit ce code en écran de
 * preuve, puis rejoue la requête.
 */
async function exigerFenetreDeConfiance(db: PrismaClient, identite: Identite): Promise<void> {
  const ouverte = await fenetreConfianceOuverte(db, identite.sessionId);
  if (!ouverte) throw ERREURS.REVERIFICATION_REQUISE();
}
