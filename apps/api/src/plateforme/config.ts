/**
 * Les réglages qui viennent de l'environnement — F0.2
 *
 * **Les fonctions reçoivent l'environnement, elles ne le lisent pas.** C'est la
 * convention de `apps/mobile/src/noyau/config.ts` : ça les rend éprouvables, et
 * ça rend visible ce dont elles dépendent. C'est `main.ts` qui les appelle avec
 * `process.env`, parce que c'est le seul fichier du paquet qui ait le droit de
 * décider.
 *
 * **Elles lèvent plutôt que de se rabattre sur un défaut.** Une origine mal
 * orthographiée ne se manifeste pas par un message d'erreur : le navigateur
 * refuse la réponse, le serveur n'en journalise rien, et l'application web
 * paraît simplement cassée. Mieux vaut que le service refuse de démarrer sur
 * une phrase qui nomme la variable.
 *
 * Les sept autres `process.env` du paquet restent où ils sont. Les rapatrier
 * ici toucherait `main.ts`, `db.ts`, `jobs/index.ts` et `service.ts` — du
 * hors-périmètre dans un sprint déjà large.
 */
import { auth } from '@jp/contracts';

/** Les noms écrits UNE fois. Une faute de frappe sur un littéral est muette. */
export const CLE_ORIGINES = 'ORIGINES_AUTORISEES';
export const CLE_DUREE_JETON_ACCES = 'DUREE_JETON_ACCES_MS';

/**
 * Une origine, au sens du navigateur : `schéma://hôte[:port]`.
 *
 * **Ni chemin, ni barre oblique finale, et ce n'est pas du pédantisme** :
 * l'en-tête `Origin` qu'un navigateur envoie n'en porte jamais. `https://jp.mg/`
 * n'est donc égal à aucune origine réelle, et la comparaison échouera pour
 * toujours, en silence.
 */
const ORIGINE_VALIDE = /^https?:\/\/[^/\s]+$/;

/** Le plancher de la durée du jeton d'accès — voir `dureeJetonAccesMs`. */
const PLANCHER_JETON_ACCES_MS = 60_000;

/**
 * La liste blanche d'origines — décision D7, règle R-C18.
 *
 * **Ce qu'elle protège** : le navigateur de l'utilisatrice contre les sites
 * tiers. Le serveur configurait jusqu'ici `origin: true` — « n'importe quelle
 * origine, et avec les identifiants ». Tant que le jeton voyageait dans un
 * en-tête posé par notre seul code, c'était mou sans être exploitable. **Un
 * cookie, lui, le navigateur l'envoie tout seul** : une page malveillante
 * ouverte dans un autre onglet appellerait l'API avec le cookie de la victime,
 * et pourrait lire la réponse.
 *
 * **Ce qu'elle NE protège PAS.** L'application mobile n'envoie aucune origine :
 * CORS ne s'applique ni à elle, ni à `curl`, ni à un script. Une liste blanche
 * n'est pas un contrôle d'accès à l'API — ce sont l'authentification et le
 * débit qui la gardent.
 *
 * Une liste **vide est acceptée** : elle dit « aucun navigateur ne lit de
 * réponse », ce qui est la posture juste pour un service que seul le mobile
 * appelle. La variable reste néanmoins obligatoire — un oubli et un choix
 * délibéré ne doivent pas se ressembler.
 */
export function originesAutorisees(env: Record<string, string | undefined>): readonly string[] {
  const brut = env[CLE_ORIGINES];
  if (brut === undefined) {
    throw new Error(
      `${CLE_ORIGINES} n'est pas définie. Listez les origines séparées par des virgules ` +
        `(ex. « http://localhost:5173,http://localhost:8081 »), ou la chaîne vide si aucun ` +
        `navigateur ne doit lire de réponse. Voir .env.example.`,
    );
  }

  const origines = brut
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o.length > 0);

  for (const origine of origines) {
    if (!ORIGINE_VALIDE.test(origine)) {
      throw new Error(
        `${CLE_ORIGINES} contient « ${origine} », qui n'est pas une origine. ` +
          `Une origine s'écrit schéma://hôte[:port], sans chemin ni barre oblique finale — ` +
          `« https://jp.mg », pas « https://jp.mg/ » ni « https://jp.mg/app ».`,
      );
    }
  }

  // Deux entrées identiques ne cassent rien, mais elles signalent presque
  // toujours une liste recopiée à la main entre deux environnements.
  return [...new Set(origines)];
}

/**
 * La durée de vie du jeton d'accès — spéc §9.
 *
 * **C'est un paramètre, pas une constante**, et c'est le seul moyen de revenir
 * en arrière sans déployer si une part des clients ne sait pas rafraîchir : on
 * remonte la durée, le temps de corriger. Le dépôt sait déjà faire un réglage
 * modifiable sans déploiement pour le débit ; la variable d'environnement en
 * est la version pauvre. **Dette assumée, notée comme telle dans la spéc.**
 *
 * Le plancher d'une minute n'est pas une opinion sur la bonne durée : il
 * attrape la faute de frappe qui arrivera, écrire `900` en pensant secondes là
 * où la variable est en millisecondes. Sans lui, chaque requête déclencherait
 * une rotation.
 */
export function dureeJetonAccesMs(env: Record<string, string | undefined>): number {
  const brut = env[CLE_DUREE_JETON_ACCES];
  if (brut === undefined || brut.trim() === '') return auth.ACCESS_TTL_MS;

  const valeur = Number(brut);
  if (
    !Number.isInteger(valeur) ||
    valeur < PLANCHER_JETON_ACCES_MS ||
    valeur > auth.REFRESH_ABSOLUTE_TTL_MS
  ) {
    throw new Error(
      `${CLE_DUREE_JETON_ACCES} doit être un entier de millisecondes entre ` +
        `${PLANCHER_JETON_ACCES_MS} (une minute) et ${auth.REFRESH_ABSOLUTE_TTL_MS} ` +
        `(le plafond absolu d'une session) ; reçu « ${brut} ». ` +
        `Attention : la valeur est en MILLISECONDES.`,
    );
  }
  return valeur;
}

/**
 * La durée du jeton d'accès, lue UNE fois et retenue.
 *
 * La fonction pure ci-dessus reste le contrat éprouvable ; celle-ci est la
 * commodité dont `emettreJetonAcces` a besoin, pour ne pas faire transiter un
 * nombre à travers la route, le service et le dépôt — quatre signatures
 * élargies pour une constante d'exploitation.
 *
 * La mémoïsation n'est pas une optimisation : elle garantit que **toutes les
 * sessions d'un même processus partagent la même durée**. Relire
 * `process.env` à chaque appel laisserait un changement à chaud produire des
 * jetons de durées différentes, et un test d'expiration introuvable.
 */
let dureeRetenue: number | undefined;

export function dureeJetonAcces(): number {
  dureeRetenue ??= dureeJetonAccesMs(process.env);
  return dureeRetenue;
}
