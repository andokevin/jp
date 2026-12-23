/**
 * Le point d'entrée — ce qui transforme un paquet en service
 *
 * `index.ts` est la FAÇADE du paquet : il est importé par d'autres, et ne
 * doit donc rien démarrer. Ce fichier-ci est l'inverse — il n'est jamais
 * importé, il est exécuté. C'est le seul endroit du paquet qui a le droit de
 * DÉCIDER : quelle base, quel port, quelles interfaces, quels modules.
 *
 * Il vit à la racine de `src/` et nulle part ailleurs. `plateforme/` ne peut
 * pas l'accueillir — ESLint y interdit tout import de `modules/**`, et ce
 * fichier doit précisément relier les deux mondes. `modules/identite/` non
 * plus : un domaine ne possède pas le serveur, et ils seront seize.
 *
 * La règle qu'il s'impose en échange de ce privilège : **il assemble, il ne
 * calcule jamais.** Aucune logique métier ici, jamais.
 */
import { creerServeur, arretPropre } from './plateforme/serveur.js';
import { db, fermerDb } from './plateforme/db.js';
import {
  originesAutorisees,
  dureeJetonAcces,
  configPaiement,
  configVerification,
  configStockage,
  configCourriel,
  urlWeb,
  urlPartage,
} from './plateforme/config.js';
import { enregistrerRoutes } from './modules/identite/routes.js';
import { enregistrerRoutesCatalogue } from './modules/catalogue/routes.js';
import { enregistrerRoutesReservation } from './modules/stock/routes.js';
import { enregistrerRoutesLivraison } from './modules/livraison/routes.js';
import { enregistrerRoutesCommande } from './modules/commande/routes.js';
import { clientPapi } from './modules/paiement/papi.js';
import { enregistrerRoutesPaiement } from './modules/paiement/routes.js';
import { enregistrerRoutesNotification } from './modules/notification/routes.js';
import { enregistrerRoutesFidelite } from './modules/fidelite/routes.js';
import { enregistrerRoutesPromotion } from './modules/promotion/routes.js';
import { enregistrerRoutesDirect } from './modules/direct/routes.js';
import { enregistrerRoutesContenu } from './modules/contenu/routes.js';
import { prestataireFactice } from './modules/direct/index.js';
import { brancherCourriel, brevo } from './modules/notification/index.js';
import { enregistrerRoutesLitige } from './modules/litige/routes.js';
import { enregistrerMedias, stockageDisque, stockageObjet } from './plateforme/stockage.js';
import { dependancesVerification, type OptionsVerification } from './modules/identite/index.js';
import { empilerDecision } from './jobs/verification.js';
import { Redis } from 'ioredis';
import { Limiteur } from './plateforme/debit.js';
import { MagasinDebitRedis } from './plateforme/debit-redis.js';
import { mesures } from './observabilite/index.js';

/**
 * Le port. 3000 par défaut, et ce n'est pas un choix libre : `apps/web`
 * grave déjà `http://127.0.0.1:3000` en repli dans son point de montage.
 * En changer sans toucher au web casserait le parcours sans un mot.
 */
const PORT = Number(process.env['PORT'] ?? 3000);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error(`PORT doit être un entier entre 1 et 65535 ; reçu « ${process.env['PORT']} ».`);
}

/**
 * L'interface d'écoute. `0.0.0.0` = toutes les cartes réseau, donc le Wi-Fi.
 *
 * Le défaut de Fastify est `127.0.0.1`, qui suffirait au web — il tourne sur
 * cette machine. Mais un téléphone qui tape l'adresse locale de la machine
 * recevrait un refus de connexion que le serveur ne journaliserait même pas,
 * et l'application afficherait « pas de connexion » à quelqu'un de
 * parfaitement connecté.
 *
 * Le coût est réel et assumé : sur un réseau partagé, cette API de
 * développement est joignable par les autres machines. Deux garde-fous la
 * bornent — elle se connecte avec le rôle RESTREINT `jp_app`, donc les
 * REVOKE tiennent ; et `docker-compose.yml` n'expose PostgreSQL que sur
 * `127.0.0.1`, donc la base elle-même reste hors d'atteinte.
 */
const HOTE = process.env['HOST'] ?? '0.0.0.0';

// Le client Prisma. Aucune connexion réseau n'est ouverte ici : Prisma est
// paresseux, il se connecte à la première requête. En revanche, un
// DATABASE_URL_APP absent ou égal à DATABASE_URL échoue DÈS MAINTENANT —
// c'est tout l'intérêt, la panne arrive avant qu'un client ne soit servi.
const base = db();

/**
 * Les origines de navigateur autorisées *(D7, R-C18)*, et la durée du jeton
 * d'accès *(spéc §9)*.
 *
 * Les deux sont lues ICI, au démarrage, et les deux LÈVENT sur une valeur
 * fautive. C'est délibéré : une origine avec une barre oblique finale ne
 * produit aucune erreur visible — le navigateur refuse la réponse, le serveur
 * n'en journalise rien, et le web paraît cassé sans raison. Mieux vaut que le
 * service refuse de démarrer sur une phrase qui nomme la variable.
 *
 * `dureeJetonAcces()` n'est pas appelée pour sa valeur mais pour son effet :
 * elle valide et retient. Sans cet appel, une durée illisible ne se
 * manifesterait qu'au premier rafraîchissement, des heures plus tard.
 */
const ORIGINES = originesAutorisees(process.env);
dureeJetonAcces();

/**
 * La vérification boutique *(F0.6)*. Lue ici et levée ici si elle est posée à
 * moitié ; absente, l'API démarre et les routes de vérification répondent 503.
 * Le travailleur qui applique les décisions est un AUTRE processus
 * (`travailleurs.ts`) : l'API ne fait qu'empiler.
 */
const cfgVerification = configVerification(process.env);
const verification: OptionsVerification | undefined = cfgVerification
  ? {
      deps: dependancesVerification(cfgVerification),
      webhook: {
        secret: cfgVerification.secretWebhook,
        environnement: cfgVerification.environnement,
      },
      empiler: empilerDecision,
    }
  : undefined;

// F0.15 — lue ici pour son effet : sans JP_URL_WEB en production, le service
// refuse de démarrer plutôt que d'envoyer des liens de contestation morts.
urlWeb(process.env);

// Lot MVP 1 — les courriels par Brevo. Sans clé : rien ne part (développement
// seulement — en production, `configCourriel` refuse de démarrer).
const cfgCourriel = configCourriel(process.env);
if (cfgCourriel) brancherCourriel(brevo(cfgCourriel));
else
  console.warn(
    'BREVO_CLE absent : les codes ne partent pas par courriel (OTP_EN_CLAIR pour les lire).',
  );

// F0.16 — aucun fournisseur SMS n'est encore branché : en production, le dire
// fort. L'écran annoncerait « code envoyé » et rien ne partirait.
if (process.env['NODE_ENV'] === 'production') {
  console.error('⚠️  Aucun fournisseur SMS configuré : les codes de téléphone ne partent pas.');
}

// F0.14 (D2) — le débit sur Redis quand il est là : toutes les instances de
// l'API partagent alors les mêmes compteurs, et un redémarrage ne les remet
// pas à zéro. Sans REDIS_URL (développement), en mémoire — et on le dit.
const URL_REDIS = process.env['REDIS_URL'];
const redisDebit = URL_REDIS ? new Redis(URL_REDIS, { maxRetriesPerRequest: 2 }) : null;
// Sans écouteur, ioredis rend chaque erreur de connexion « non gérée » et
// remplit les journaux ; la panne, elle, est comptée par `surPanne`.
redisDebit?.on('error', () => undefined);
const limiteur = redisDebit
  ? new Limiteur(
      new MagasinDebitRedis(redisDebit, 'jp:debit:', () =>
        mesures.compter('debit.redis_indisponible'),
      ),
    )
  : new Limiteur();
if (!redisDebit) console.warn('REDIS_URL absent : le débit est tenu en mémoire de ce processus.');

// F0.14 — le nombre de relais devant l'API (TRUST_PROXY=1 derrière un seul
// répartiteur). Absent : le comportement historique, à fixer au déploiement.
const confiance = process.env['TRUST_PROXY'];
const CONFIANCE_PROXY =
  confiance === undefined
    ? undefined
    : /^\d+$/.test(confiance)
      ? Number(confiance)
      : confiance === 'true';

// F1.1 (D4), lot MVP 7 — les photos : le disque en développement, un stockage
// objet compatible S3 (Cloudflare R2) en production.
const MEDIAS = configStockage(process.env);
const STOCKAGE = MEDIAS.mode === 'objet' ? stockageObjet(MEDIAS) : stockageDisque(MEDIAS);

// F4.1 — le paiement par Papi. Sans PAPI_CLE, l'API démarre et les routes de
// paiement répondent 503 ; posée sans adresse de notification publique, elle
// refuse de démarrer (des paiements dont l'issue ne reviendrait jamais seule).
const cfgPaiement = configPaiement(process.env);
const PAIEMENT = cfgPaiement
  ? {
      prestataire: clientPapi({ cle: cfgPaiement.cle, urlBase: cfgPaiement.urlBase }),
      urlNotification: cfgPaiement.urlNotification,
      urlRetour: cfgPaiement.urlRetour,
      modeTest: cfgPaiement.modeTest,
    }
  : null;
if (!PAIEMENT) console.warn('PAPI_CLE absent : le paiement est désactivé (503).');

const app = await creerServeur({
  db: base,
  origines: ORIGINES,
  limiteur,
  ...(CONFIANCE_PROXY !== undefined ? { confianceProxy: CONFIANCE_PROXY } : {}),
  // Le point d'injection des routes métier. Aujourd'hui un module, demain
  // seize : cette fonction est l'unique endroit où la liste s'allonge.
  modules: (fastify, prisma) => {
    enregistrerRoutes(fastify, prisma, verification, limiteur);
    // V2-8 — les liens partagés pointent vers JP_URL_PARTAGE.
    enregistrerRoutesCatalogue(fastify, prisma, limiteur, STOCKAGE, urlPartage(process.env));
    enregistrerRoutesReservation(fastify, prisma, limiteur);
    enregistrerRoutesLivraison(fastify, prisma, limiteur);
    enregistrerRoutesCommande(fastify, prisma, STOCKAGE, limiteur);
    enregistrerRoutesPaiement(fastify, prisma, PAIEMENT, limiteur);
    enregistrerRoutesNotification(fastify, prisma, limiteur);
    // V2-3 — suivre une boutique.
    enregistrerRoutesFidelite(fastify, prisma, limiteur);
    // V2-10 — les promotions boutique (F7.22).
    enregistrerRoutesPromotion(fastify, prisma, limiteur);
    // V2-4a — le direct ; la vidéo factice tant que le prestataire n'est pas choisi (V2-4b).
    enregistrerRoutesDirect(fastify, prisma, limiteur, STOCKAGE, prestataireFactice);
    // V2-5 — le fil « Abonnements ».
    enregistrerRoutesContenu(fastify, prisma, STOCKAGE);
    enregistrerRoutesLitige(fastify, prisma, STOCKAGE, limiteur);
    // D4 — le dossier des photos, servi tant qu'aucun stockage objet n'existe.
    // Le stockage objet sert ses fichiers lui-même : `/medias/*` n'existe qu'en disque.
    if (MEDIAS.mode === 'disque') enregistrerMedias(fastify, MEDIAS.dossier);
  },
});

// AVANT `listen`, jamais après. `process.once` s'abonne et rend la main
// aussitôt : le coût est nul. Tant qu'il n'a pas eu lieu, Node applique sa
// disposition par défaut — un Ctrl+C tue le processus net, sans fermer ni
// les requêtes en vol ni la base.
arretPropre(app, fermerDb);

// La dernière ligne, et le processus ne se terminera plus : une socket en
// écoute est un handle référencé, et la boucle d'événements refuse de rendre
// la main tant qu'il en reste un.
await app.listen({ port: PORT, host: HOTE });
