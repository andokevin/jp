/**
 * Le serveur — S3.1
 *
 * Fastify, un seul service, seize modules. Pas de micro-services : à cette
 * taille d'équipe, le coût de coordination dépasse le gain d'isolation.
 *
 * Ce fichier **assemble** les huit briques de la plateforme. Il ne contient
 * aucune logique métier, et n'importe aucun module de domaine — la règle est
 * appliquée par ESLint.
 */
import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import { HEADERS, auth } from '@jp/contracts';
import { languageFromHeader } from '@jp/i18n';
import { avecContexte, type Contexte } from './contexte.js';
import { ErreurMetier, erreurInterne, erreurs } from './erreurs.js';
import { jetonDepuisEnTete, verifierJeton, type Identite } from './auth.js';
import { accesDe, PUBLIQUE } from './acces.js';
import { verifierJetonInvite, type Invite } from './invite.js';
import { Limiteur } from './debit.js';
import type { PrismaClient } from '../genere/prisma/client.js';
/**
 * Les méthodes HTTP que l'API sert — la source de la liste CORS.
 *
 * Un test les compare à l'inventaire déclaré par les modules : une route
 * servie avec une méthode absente d'ici casse la construction, au lieu de
 * casser silencieusement dans un navigateur six semaines plus tard.
 */
export const METHODES_SERVIES = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

declare module 'fastify' {
  interface FastifyRequest {
    contexte: Contexte;
    identite: Identite | null;
    /** F0.10 — posé seulement sur une route `'invite'` appelée sans compte (D4). */
    invite: Invite | null;
  }
  interface FastifyInstance {
    /** F0.10 — les routes qui n'exigent pas de compte, `"POST /chemin"`, triées. */
    routesOuvertes: () => readonly string[];
  }
}

/**
 * Le libellé d'appareil, dans l'ordre de préférence *(F0.2, §8.2)*.
 *
 *   1. `X-Device-Label`, validé par le contrat — 64 caractères, pas de
 *      caractère de contrôle ni de format ;
 *   2. à défaut, un dérivé GROSSIER du `User-Agent` : son premier segment,
 *      celui qui porte « Mozilla/5.0 » ou le nom d'une application ;
 *   3. à défaut, « Appareil inconnu ».
 *
 * **Un en-tête invalide ne fait pas échouer la requête** : il est simplement
 * ignoré au profit du repli. Refuser une connexion parce qu'un téléphone se
 * nomme mal serait disproportionné — le libellé est une aide à la lecture,
 * pas une donnée dont dépend l'authentification.
 */
function libelleAppareil(enTetes: Record<string, unknown>): string {
  const brut = enTetes[HEADERS.deviceLabel.toLowerCase()];
  if (typeof brut === 'string') {
    const valide = auth.deviceLabel.safeParse(brut);
    if (valide.success) return valide.data;
  }

  const ua = enTetes['user-agent'];
  if (typeof ua === 'string' && ua.trim().length > 0) {
    const segment = ua.split(' ')[0]?.trim();
    if (segment) return segment.slice(0, auth.DEVICE_LABEL_MAX_LENGTH);
  }

  return 'Appareil inconnu';
}

export interface OptionsServeur {
  readonly db: PrismaClient;
  readonly limiteur?: Limiteur;
  readonly journaux?: boolean;
  readonly modules?: (app: FastifyInstance, db: PrismaClient) => void;
  /**
   * Les origines de navigateur autorisées à LIRE une réponse *(D7, R-C18)*.
   *
   * Omise, elle vaut liste vide : aucun navigateur n'est servi. C'est le bon
   * défaut pour les tests, qui passent par `app.inject` — lequel court-circuite
   * la pile HTTP, donc CORS ne s'y applique jamais. Le défaut permissif serait
   * l'inverse : une protection qu'on croit posée et qui ne l'est pas.
   *
   * `main.ts` la remplit depuis `config.originesAutorisees(process.env)`.
   */
  readonly origines?: readonly string[];
  /**
   * F0.14 — combien de relais (répartiteur, CDN) précèdent l'API. `req.ip`
   * est lu à cette profondeur dans `X-Forwarded-For` ; `true` (le défaut
   * historique) croit l'adresse la plus à gauche, que le client écrit
   * lui-même — et le plafond OTP par IP se contourne alors.
   */
  readonly confianceProxy?: boolean | number;
}

export async function creerServeur(options: OptionsServeur): Promise<FastifyInstance> {
  const app = Fastify({
    logger:
      options.journaux === false
        ? false
        : {
            level: process.env['LOG_LEVEL'] ?? 'info',
            // Défense de profondeur. Le sérialiseur `req` de Fastify 5 ne rend
            // aujourd'hui que method, url, host et adresse — pas les en-têtes,
            // donc rien ne fuit par ce chemin. Mais `req.log.error({ err })`
            // du gestionnaire d'erreurs sérialise l'objet entier, et il
            // suffira qu'on ajoute un sérialiseur maison pour que ces chemins
            // deviennent réels. Une liste posée d'avance coûte zéro ;
            // découvrir la fuite dans un journal exporté coûte un incident.
            redact: {
              paths: [
                'req.headers.authorization',
                'req.headers["x-guest-session"]',
                'req.body.guestToken',
                // F0.15 — le lien de contestation rend une adresse de compte.
                'req.body.token',
                'req.headers.cookie',
                'res.headers["set-cookie"]',
                'req.body.jetonRafraichissement',
                'req.body.motDePasse',
                'req.body.password',
              ],
              censor: '[retiré]',
            },
          },
    // Fastify fabrique son propre identifiant ; on impose le nôtre, qui
    // vient de l'en-tête s'il existe. C'est ce qui permet de suivre une
    // requête depuis l'application mobile jusqu'à la file asynchrone.
    genReqId: (req) => (req.headers[HEADERS.correlation.toLowerCase()] as string) ?? randomUUID(),
    disableRequestLogging: false,
    // Un nombre N : on croit les N relais les plus proches (`hop < N`). Écrit
    // en fonction : les types de Fastify n'acceptent pas le nombre directement.
    trustProxy:
      typeof options.confianceProxy === 'number'
        ? (
            (n: number) => (_adresse: string, saut: number) =>
              saut < n
          )(options.confianceProxy)
        : (options.confianceProxy ?? true),
  });

  await app.register(helmet, { contentSecurityPolicy: false });

  // `origin: true` renvoyait l'origine appelante quelle qu'elle soit, ET avec
  // `credentials` — soit « n'importe quel site peut lire nos réponses au nom de
  // la personne connectée ». Tant que le jeton voyageait dans un en-tête posé
  // par notre seul code, c'était mou sans être exploitable : un site tiers ne
  // connaît pas le jeton. Un COOKIE, lui, le navigateur l'envoie tout seul —
  // et F0.2 en pose un côté web. D'où la liste explicite, avant tout cookie.
  //
  // Liste vide = aucune origine servie. Ce n'est pas une panne : l'application
  // mobile n'envoie aucune origine, CORS ne la concerne pas (D7, R-C18).
  //
  // ⚠️ **Les méthodes doivent être déclarées.** Par défaut, `@fastify/cors`
  // n'autorise que `GET,HEAD,POST` : un navigateur se voyait donc refuser
  // `PATCH /identite/profil` et les deux `DELETE /identite/sessions…` au
  // préflight, alors que l'API les sert. Le symptôme ne ressemble à rien —
  // `fetch` rejette avec un `TypeError`, exactement comme un câble débranché,
  // et le client annonce « pas de connexion » à quelqu'un de parfaitement
  // connecté. Le navigateur cache délibérément la raison.
  //
  // Les en-têtes, eux, restent REFLÉTÉS : `@fastify/cors` renvoie ce que le
  // préflight demande. C'est sans risque — l'autorisation d'un en-tête ne
  // donne rien de plus que ce que le serveur accepterait de toute façon, et le
  // contrôle qui compte porte sur l'ORIGINE. Les figer obligerait à modifier le
  // serveur à chaque en-tête ajouté côté client.
  await app.register(cors, {
    origin: [...(options.origines ?? [])],
    credentials: true,
    methods: [...METHODES_SERVIES],
    // Un préflight par écriture double les allers-retours sur un réseau lent.
    // Vingt-quatre heures de cache, c'est le plafond que Chrome applique de
    // toute façon ; Firefox s'arrête à 24 h lui aussi.
    maxAge: 86_400,
    // `exposedHeaders` : sans lui, un navigateur cache `Retry-After` au code de
    // la page (ce n'est pas un en-tête « simple » pour CORS) — et le web ne
    // pourrait pas afficher le décompte d'un refus de débit (F0.14 RD-3).
    exposedHeaders: ['Retry-After'],
  });

  const limiteur = options.limiteur ?? new Limiteur();
  app.decorate('limiteur', limiteur);

  // ── Le contexte, posé avant tout le reste ────────────────────────────────
  app.addHook('onRequest', async (req, reply) => {
    const jeton = jetonDepuisEnTete(req.headers.authorization);
    const identite = jeton ? await verifierJeton(options.db, jeton) : null;
    const appareil = libelleAppareil(req.headers);

    const contexte: Contexte = {
      correlation: String(req.id),
      language: languageFromHeader(req.headers['accept-language']),
      ...(identite ? { userId: identite.userId } : {}),
      ...(req.ip ? { ipAddress: req.ip } : {}),
      economieDonnees: req.headers[HEADERS.dataSaver.toLowerCase()] === '1',
      // Toujours défini : `libelleAppareil` se rabat sur « Appareil inconnu ».
      appareil,
    };

    req.contexte = contexte;
    req.identite = identite;
    req.invite = null;
    // Le client peut citer cet identifiant dans un signalement.
    reply.header(HEADERS.correlation, contexte.correlation);

    // ── F0.10 (D3) — la liste blanche, APRÈS le contexte ─────────────────
    //
    // Après : l'erreur 401 doit sortir dans la langue de la requête, avec sa
    // corrélation. Deux passages libres, et seulement deux :
    //   · une URL sans route (`url` indéfinie) — c'est au 404 de répondre ;
    //     la fermer rendrait 401 sur une faute de frappe, et dirait par
    //     contraste quelles adresses existent ;
    //   · la route `OPTIONS *` de `@fastify/cors` — la pré-requête ne porte
    //     jamais de jeton. Elle SEULE : une route OPTIONS déclarée plus tard
    //     suivra la liste blanche comme les autres.
    if (req.routeOptions.url === undefined) return;
    if (req.method === 'OPTIONS' && req.routeOptions.url === '*') return;
    const acces = accesDe(req.routeOptions.config);
    if (acces === 'public' || identite) return;
    // Un jeton de compte PRÉSENTÉ mais refusé n'est pas une invitation à
    // passer en invité : la personne connectée dont l'accès a expiré doit
    // rafraîchir sa session, pas réserver sous une identité d'invité.
    if (acces === 'invite' && jeton === null) {
      const jetonInvite = req.headers[HEADERS.guestSession.toLowerCase()];
      req.invite =
        typeof jetonInvite === 'string' ? await verifierJetonInvite(options.db, jetonInvite) : null;
      if (req.invite) return;
    }
    throw erreurs.nonAuthentifie();
  });

  // ── F0.10 — le registre des routes ouvertes ───────────────────────────
  //
  // Tenu à l'enregistrement, pas recalculé : un test compare cette liste à
  // la liste attendue, ce qui fait d'une route publique ajoutée une
  // décision relue plutôt qu'un oubli. HEAD est écarté : Fastify le crée
  // seul pour chaque GET, avec la même configuration.
  const ouvertes: string[] = [];
  app.addHook('onRoute', (route) => {
    const methodes = Array.isArray(route.method) ? route.method : [route.method];
    const acces = accesDe(route.config);
    if (acces === 'compte') return;
    for (const m of methodes) if (m !== 'HEAD') ouvertes.push(`${m} ${route.url} (${acces})`);
  });
  app.decorate('routesOuvertes', () => [...ouvertes].sort());

  // ── F0.9 (RE-7) — `Vary`, sur TOUTE réponse, erreurs et 404 compris ──────
  //
  // Toute réponse peut dépendre de deux en-têtes : la langue (messages
  // d'erreur traduits) et l'économie de données. Sans `Vary`, un cache
  // intermédiaire — opérateur, CDN — servirait la version malgache à un
  // francophone, ou la version légère à qui ne l'a pas demandée.
  //
  // `onSend` et non `onRequest`, et une FUSION et non un `reply.header` :
  // `reply.header` REMPLACE la valeur, or `@fastify/cors` pose déjà
  // `Vary: Origin`, et une route peut poser le sien. Écraser `Origin`
  // laisserait un cache servir l'`Access-Control-Allow-Origin` d'une origine à
  // une autre (défaut trouvé en revue). `onSend` passe aussi après une erreur
  // levée dans `onRequest`, que le hook d'entrée n'aurait jamais atteinte.
  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header(
      'vary',
      fusionnerVary(reply.getHeader('vary'), [HEADERS.language, HEADERS.dataSaver]),
    );
    return payload;
  });

  // `AsyncLocalStorage` doit envelopper le TRAITEMENT, pas seulement le hook :
  // sans ça, le contexte serait perdu au premier `await` du gestionnaire.
  app.addHook('preHandler', (req, _reply, suite) => {
    avecContexte(req.contexte, suite);
  });

  // ── Une seule sortie pour les erreurs ────────────────────────────────────
  app.setErrorHandler((erreur, req, reply) => {
    const langue = req.contexte?.language ?? 'fr';
    const correlation = req.contexte?.correlation ?? String(req.id);

    if (erreur instanceof ErreurMetier) {
      // Une situation prévue : on répond proprement, sans bruit dans les
      // journaux — un 404 n'est pas un incident.
      return reply.status(erreur.statut).send(erreur.versReponse(langue, correlation));
    }

    // Fastify range les erreurs de validation dans `validation`. Le type est
    // `unknown` côté gestionnaire, d'où la vérification explicite.
    const validation = (
      erreur as {
        validation?: readonly {
          instancePath?: string;
          params?: Record<string, unknown>;
          message?: string;
        }[];
      }
    ).validation;
    if (validation) {
      const champs: Record<string, string> = {};
      for (const v of validation) {
        champs[String(v.instancePath || v.params?.['missingProperty'] || '?')] = v.message ?? '';
      }
      return reply.status(400).send({
        code: 'REQUETE_INVALIDE',
        message:
          langue === 'fr'
            ? 'Une information manque ou est incorrecte.'
            : 'Some information is missing or incorrect.',
        champs,
        correlation,
      });
    }

    // F1.1 — un refus de Fastify lui-même, AVANT tout gestionnaire : type de
    // contenu non annoncé (415), corps trop gros (413), corps illisible
    // (400). C'est une faute de la requête, pas un incident : son statut est
    // gardé, avec l'enveloppe ordinaire. Seuls les codes `FST_` en 4xx — une
    // erreur quelconque qui porterait un `statusCode` reste un 500.
    const { code, statusCode } = erreur as { code?: unknown; statusCode?: unknown };
    if (
      typeof code === 'string' &&
      code.startsWith('FST_') &&
      typeof statusCode === 'number' &&
      statusCode >= 400 &&
      statusCode < 500
    ) {
      return reply
        .status(statusCode)
        .send(erreurs.requeteInvalide().versReponse(langue, correlation));
    }

    // Inattendue : on journalise TOUT, on ne divulgue RIEN.
    req.log.error({ err: erreur, correlation }, 'erreur non gérée');
    return reply.status(500).send(erreurInterne(correlation, langue));
  });

  app.setNotFoundHandler((req, reply) => {
    const langue = req.contexte?.language ?? 'fr';
    return reply.status(404).send({
      code: 'INTROUVABLE',
      message: langue === 'fr' ? "Ceci n'existe plus." : 'This no longer exists.',
      correlation: req.contexte?.correlation ?? String(req.id),
    });
  });

  // ── Sonde de vie ─────────────────────────────────────────────────────────
  app.get('/sante', PUBLIQUE, async () => {
    await options.db.$queryRaw`SELECT 1`;
    return { etat: 'ok' };
  });

  if (options.modules) {
    options.modules(app, options.db); // On injecte les routes métier ici
  }

  return app;
}

/**
 * Arrêt propre : on cesse d'accepter, on laisse finir ce qui est en cours, on
 * ferme la base. Sans ça, un déploiement coupe des requêtes en vol — et une
 * requête de paiement coupée est exactement ce que `RB10` doit éviter.
 */
export function arretPropre(app: FastifyInstance, fermerDb: () => Promise<void>): void {
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      void (async () => {
        app.log.info(`${signal} reçu — arrêt propre`);
        await app.close();
        await fermerDb();
        process.exit(0);
      })();
    });
  }
}

/**
 * Ajoute des noms à un `Vary` existant, sans doublon et sans casse différente
 * (`Origin` et `origin` sont le même en-tête). Exportée pour le test.
 */
export function fusionnerVary(
  existant: string | number | readonly string[] | undefined,
  ajouts: readonly string[],
): string {
  const brut = Array.isArray(existant) ? existant.join(',') : String(existant ?? '');
  const noms = brut
    .split(',')
    .map((n) => n.trim())
    .filter((n) => n !== '');
  for (const a of ajouts) {
    if (!noms.some((n) => n.toLowerCase() === a.toLowerCase())) noms.push(a);
  }
  return noms.join(', ');
}
