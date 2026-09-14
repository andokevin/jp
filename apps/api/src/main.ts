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
import { enregistrerRoutes } from './modules/identite/routes.js';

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

const app = await creerServeur({
  db: base,
  // Le point d'injection des routes métier. Aujourd'hui un module, demain
  // seize : cette fonction est l'unique endroit où la liste s'allonge.
  modules: (fastify, prisma) => {
    enregistrerRoutes(fastify, prisma);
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
