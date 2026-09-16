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
import { auth, HEADERS, idempotencyKeySchema } from '@jp/contracts';
import { service } from './service.js';
import { Limiteur, REGLES } from '../../plateforme/debit.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { executerUneSeuleFois } from '../../plateforme/idempotence.js';
import { exigerIdentite, fenetreConfianceOuverte, type Identite } from '../../plateforme/auth.js';
import { ERREURS } from './erreurs.js';

export const routes = [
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
] as const;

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

export function enregistrerRoutes(app: FastifyInstance, db: PrismaClient) {
  const limiteur = new Limiteur();

  // 1. Send an OTP
  app.post('/identite/otp/emettre', async (req, reply) => {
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

        const cleLimiteur = `otp:${donnees.email}`;
        const verdict = await limiteur.verifier(cleLimiteur, REGLES.ecriture);
        if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);

        const corps = await service.demanderCode(db, donnees);
        return { status: 202, corps };
      },
    );

    reply.code(resultat.status);
    return resultat.corps;
  });

  // 2. Verify OTP and create full account
  // 2. Verify OTP and create full account
  app.post('/identite/otp/verifier', async (req, reply) => {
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
  app.post('/identite/connexion', async (req, reply) => {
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
  app.post('/identite/rafraichir', async (req, reply) => {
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

  // 9. Couper TOUS LES AUTRES appareils (RG-8)
  app.delete('/identite/sessions', async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    await exigerFenetreDeConfiance(db, identite);
    const reponse = await service.couperLesAutresAppareils(db, identite);
    return reply.code(200).send(reponse);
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
