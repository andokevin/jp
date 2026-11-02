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

// ═══════════════════════════════════════════════════════════════════════════
// F0.6 — le prestataire de vérification d'identité (Didit)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Les sept variables de la vérification boutique (cinq requises) *(spec F0.6 §4, §5.3, D4)*.
 *
 * **Deux secrets distincts, jamais confondus** : `DIDIT_CLE_API` sort (nous
 * appelons Didit), `DIDIT_SECRET_WEBHOOK` entre (Didit nous appelle). Les
 * confondre donnerait à quiconque reçoit un webhook le pouvoir d'en émettre.
 *
 * `VERIFICATION_POIVRE_EMPREINTE` est le poivre du HMAC des numéros de pièce
 * (D4). Il vit HORS base : une fuite de la table seule ne rend rien. Le changer
 * rend toutes les empreintes existantes inutilisables — c'est un secret à
 * sauvegarder, pas à régénérer.
 */
export interface ConfigVerification {
  readonly cleApi: string;
  readonly fluxId: string;
  readonly secretWebhook: string;
  readonly poivreEmpreinte: string;
  /** Rejeter un webhook `sandbox` en production, et l'inverse (§5.2). */
  readonly environnement: 'live' | 'sandbox';
  /** Où Didit renvoie la personne à la fin du parcours (page web de retour). */
  readonly urlRetour: string;
  readonly urlBase: string;
}

export const CLES_VERIFICATION = {
  cleApi: 'DIDIT_CLE_API',
  fluxId: 'DIDIT_FLUX_ID',
  secretWebhook: 'DIDIT_SECRET_WEBHOOK',
  poivreEmpreinte: 'VERIFICATION_POIVRE_EMPREINTE',
  environnement: 'DIDIT_ENVIRONNEMENT',
  urlRetour: 'DIDIT_URL_RETOUR',
  urlBase: 'DIDIT_URL_BASE',
} as const;

/**
 * Lit la configuration de vérification.
 *
 * **Rend `null` si AUCUNE variable n'est posée** : un poste de développement
 * sans compte Didit doit pouvoir démarrer l'API pour travailler sur autre
 * chose. Les routes de vérification répondent alors 503 « indisponible ».
 * **Lève si elles le sont à moitié** : une clé d'API sans secret de webhook,
 * c'est des dossiers déposés dont aucun verdict ne pourra jamais être reçu —
 * le pire des deux mondes, et il ne se voit qu'en recette.
 */
export function configVerification(
  env: Record<string, string | undefined>,
): ConfigVerification | null {
  const lire = (cle: string) => env[cle]?.trim() ?? '';
  const requises = [
    CLES_VERIFICATION.cleApi,
    CLES_VERIFICATION.fluxId,
    CLES_VERIFICATION.secretWebhook,
    CLES_VERIFICATION.poivreEmpreinte,
    CLES_VERIFICATION.urlRetour,
  ];
  const posees = requises.filter((c) => lire(c) !== '');
  if (posees.length === 0) return null;
  const manquantes = requises.filter((c) => lire(c) === '');
  if (manquantes.length > 0) {
    throw new Error(
      `Configuration de vérification incomplète : ${manquantes.join(', ')} manque(nt). ` +
        `Posez les cinq variables, ou aucune (la vérification est alors désactivée). Voir .env.example.`,
    );
  }

  // 32 caractères : en deçà, le poivre se devine plus vite que la table ne se vole.
  if (lire(CLES_VERIFICATION.poivreEmpreinte).length < 32) {
    throw new Error(`${CLES_VERIFICATION.poivreEmpreinte} doit faire au moins 32 caractères.`);
  }

  const environnement = lire(CLES_VERIFICATION.environnement) || 'sandbox';
  if (environnement !== 'live' && environnement !== 'sandbox') {
    throw new Error(
      `${CLES_VERIFICATION.environnement} vaut « live » ou « sandbox » ; reçu « ${environnement} ».`,
    );
  }

  return {
    cleApi: lire(CLES_VERIFICATION.cleApi),
    fluxId: lire(CLES_VERIFICATION.fluxId),
    secretWebhook: lire(CLES_VERIFICATION.secretWebhook),
    poivreEmpreinte: lire(CLES_VERIFICATION.poivreEmpreinte),
    environnement,
    urlRetour: lire(CLES_VERIFICATION.urlRetour),
    urlBase: lire(CLES_VERIFICATION.urlBase) || 'https://verification.didit.me',
  };
}

// ── Changement d'adresse email (F0.15) ───────────────────────────────────────

export const CLE_URL_WEB = 'JP_URL_WEB';

/**
 * L'adresse publique du site web, où mène le lien de contestation (spec
 * F0.15 D5). Défaut : le Vite local — le lien n'est affiché qu'en
 * développement tant qu'aucun envoyeur de courriel n'existe. Sans barre
 * oblique finale.
 */
export function urlWeb(env: Record<string, string | undefined>): string {
  const brut = env[CLE_URL_WEB]?.trim();
  // En production, un lien vers `localhost` dans un courriel serait un lien
  // mort : la contestation (RE-5) deviendrait impossible sans que rien ne le dise.
  if (!brut && env['NODE_ENV'] === 'production') {
    throw new Error(`${CLE_URL_WEB} est obligatoire en production (lien de contestation, F0.15).`);
  }
  return (brut || 'http://localhost:5173').replace(/\/+$/, '');
}

// ═══════════════════════════════════════════════════════════════════════════
// F4.1 — le prestataire de paiement (Papi)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Les variables du paiement *(spec F4.1, D1)*. `PAPI_CLE` est le jeton de la
 * boutique Papi de JP (en-tête `Token`) : **tous les paiements arrivent sur ce
 * compte** en v1 (DP-07 amendé).
 *
 * `PAPI_URL_NOTIFICATION` est l'adresse PUBLIQUE de l'API, vue depuis
 * Internet : Papi y appelle `/paiements/papi/notification`. En local, celle
 * d'un tunnel (`ngrok http 3000`) — jamais `localhost`, que Papi ne peut pas
 * joindre.
 */
export interface ConfigPaiement {
  readonly cle: string;
  readonly urlBase: string;
  readonly urlNotification: string;
  /** Où Papi renvoie le payeur (page web `/paiement/retour`). */
  readonly urlRetour: string;
  /** `isTestMode` chez Papi : marqué « test », **mais l'argent bouge quand même**. */
  readonly modeTest: boolean;
}

export const CLES_PAIEMENT = {
  cle: 'PAPI_CLE',
  urlNotification: 'PAPI_URL_NOTIFICATION',
  urlBase: 'PAPI_URL_BASE',
  modeTest: 'PAPI_MODE_TEST',
} as const;

/**
 * Lit la configuration du paiement. **`null` sans `PAPI_CLE`** : l'API
 * démarre, les routes de paiement répondent 503 « indisponible » (comme la
 * vérification sans Didit). **Lève** si la clé est posée sans adresse de
 * notification publique valide : des paiements dont aucune issue ne
 * reviendrait seule.
 */
export function configPaiement(env: Record<string, string | undefined>): ConfigPaiement | null {
  const lire = (cle: string) => env[cle]?.trim() ?? '';
  const cle = lire(CLES_PAIEMENT.cle);
  if (!cle) return null;
  const notification = lire(CLES_PAIEMENT.urlNotification).replace(/\/+$/, '');
  if (!/^https:\/\//.test(notification)) {
    throw new Error(
      `${CLES_PAIEMENT.urlNotification} doit être l'adresse HTTPS publique de l'API ` +
        `(en local : celle du tunnel, ex. https://abcd.ngrok-free.app) ; reçu « ${notification} ».`,
    );
  }
  if (/localhost|127\.0\.0\.1/.test(notification)) {
    throw new Error(
      `${CLES_PAIEMENT.urlNotification} : Papi ne peut pas joindre « ${notification} ».`,
    );
  }
  return {
    cle,
    urlBase: (lire(CLES_PAIEMENT.urlBase) || 'https://app.papi.mg').replace(/\/+$/, ''),
    urlNotification: notification,
    urlRetour: `${urlWeb(env)}/paiement/retour`,
    modeTest: lire(CLES_PAIEMENT.modeTest) === '1',
  };
}

// ── Paiement — C4M (lot P), le second prestataire ────────────────────────────

export const CLES_C4M = {
  cle: 'C4M_CLE',
  secretWebhook: 'C4M_WEBHOOK_SECRET',
  urlBase: 'C4M_URL_BASE',
} as const;

export interface ConfigC4M {
  readonly cle: string;
  readonly secretWebhook: string;
  readonly urlBase: string;
  /** `c4m_sk_test_…` : aucun argent réel ne bouge (doc C4M §2). */
  readonly modeTest: boolean;
}

/**
 * **`null` sans `C4M_CLE`** : MVola par C4M n'est pas proposé, Papi seul reste.
 * La clé sans le secret du webhook (ou l'inverse) refuse de démarrer : des
 * paiements dont le webhook serait rejeté, ou un webhook sans paiements.
 */
export function configC4M(env: Record<string, string | undefined>): ConfigC4M | null {
  const lire = (cle: string) => env[cle]?.trim() ?? '';
  const cle = lire(CLES_C4M.cle);
  const secret = lire(CLES_C4M.secretWebhook);
  if (!cle && !secret) return null;
  if (!cle || !secret) {
    throw new Error(`${CLES_C4M.cle} et ${CLES_C4M.secretWebhook} se posent ensemble.`);
  }
  if (!/^c4m_sk_(test|live)_/.test(cle)) {
    throw new Error(`${CLES_C4M.cle} doit commencer par c4m_sk_test_ ou c4m_sk_live_.`);
  }
  if (!secret.startsWith('whsec_')) {
    throw new Error(`${CLES_C4M.secretWebhook} doit commencer par whsec_.`);
  }
  const urlBase = (lire(CLES_C4M.urlBase) || 'https://host-api.c4m.mg/api/pay/v1').replace(
    /\/+$/,
    '',
  );
  if (!urlBase.startsWith('https://')) {
    throw new Error(`${CLES_C4M.urlBase} doit être une adresse https://.`);
  }
  return { cle, secretWebhook: secret, urlBase, modeTest: cle.startsWith('c4m_sk_test_') };
}

// ── Les fichiers (F1.1, D4) ──────────────────────────────────────────────────

export const CLES_MEDIAS = { dossier: 'MEDIAS_DOSSIER', url: 'MEDIAS_URL' } as const;

/**
 * Le stockage disque des photos : un dossier et l'adresse publique sous
 * laquelle `GET /medias/*` le sert. Défauts de développement : `./medias`,
 * servi par l'API locale. **En production, refusé** tant qu'aucun stockage
 * objet n'est branché : des photos sur le disque d'une instance seraient
 * perdues au prochain déploiement, et invisibles des autres instances.
 */
export function configMedias(env: Record<string, string | undefined>): {
  readonly dossier: string;
  readonly urlBase: string;
} {
  const dossier = env[CLES_MEDIAS.dossier]?.trim() || './medias';
  const url = env[CLES_MEDIAS.url]?.trim();
  if (env['NODE_ENV'] === 'production' && !url) {
    throw new Error(`${CLES_MEDIAS.url} est obligatoire en production (photos d'article, F1.1).`);
  }
  return { dossier, urlBase: (url || 'http://127.0.0.1:3000/medias').replace(/\/+$/, '') };
}

// ── Le stockage objet (lot MVP 7) ────────────────────────────────────────────

export const CLES_STOCKAGE = {
  point: 'S3_POINT',
  seau: 'S3_SEAU',
  region: 'S3_REGION',
  cleId: 'S3_CLE_ID',
  cleSecrete: 'S3_CLE_SECRETE',
  urlPublique: 'S3_URL_PUBLIQUE',
} as const;

export type ConfigStockage =
  | ({ readonly mode: 'disque' } & ReturnType<typeof configMedias>)
  | {
      readonly mode: 'objet';
      readonly point: string;
      readonly seau: string;
      readonly region: string;
      readonly cleId: string;
      readonly cleSecrete: string;
      readonly urlPublique: string;
    };

/**
 * Où vont les photos. **`S3_SEAU` posé : un stockage objet compatible S3**
 * (Cloudflare R2 en v1), dont les six réglages sont alors tous exigés. Sinon le
 * disque — **refusé en production** : des photos sur le disque d'une instance
 * seraient perdues au prochain déploiement, et invisibles des autres.
 */
export function configStockage(env: Record<string, string | undefined>): ConfigStockage {
  const lire = (cle: string) => env[cle]?.trim() ?? '';
  const seau = lire(CLES_STOCKAGE.seau);
  if (!seau) {
    if (env['NODE_ENV'] === 'production') {
      throw new Error(
        `${CLES_STOCKAGE.seau} est obligatoire en production : les photos ne vont pas sur le disque.`,
      );
    }
    return { mode: 'disque', ...configMedias(env) };
  }
  const manquants = [
    CLES_STOCKAGE.point,
    CLES_STOCKAGE.cleId,
    CLES_STOCKAGE.cleSecrete,
    CLES_STOCKAGE.urlPublique,
  ].filter((c) => !lire(c));
  if (manquants.length > 0) {
    throw new Error(`Stockage objet : ${manquants.join(', ')} manquant(s).`);
  }
  for (const c of [CLES_STOCKAGE.point, CLES_STOCKAGE.urlPublique]) {
    if (!/^https:\/\//.test(lire(c))) throw new Error(`${c} doit être une adresse https://.`);
  }
  return {
    mode: 'objet',
    point: lire(CLES_STOCKAGE.point),
    seau,
    region: lire(CLES_STOCKAGE.region) || 'auto',
    cleId: lire(CLES_STOCKAGE.cleId),
    cleSecrete: lire(CLES_STOCKAGE.cleSecrete),
    urlPublique: lire(CLES_STOCKAGE.urlPublique),
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Lot MVP 1 — les courriels (Brevo)
// ═══════════════════════════════════════════════════════════════════════════

export const CLES_COURRIEL = {
  cle: 'BREVO_CLE',
  expediteur: 'BREVO_EXPEDITEUR',
  nomExpediteur: 'BREVO_NOM_EXPEDITEUR',
} as const;

export interface ConfigCourriel {
  readonly cle: string;
  readonly expediteur: string;
  readonly nomExpediteur: string;
}

/**
 * La clé d'API Brevo et l'adresse d'envoi (vérifiée chez Brevo). Absentes :
 * `null`, et les codes ne partent pas — seulement en développement. **En
 * production, l'API refuse de démarrer** : sans courriel, personne ne peut
 * se connecter, et l'écran annoncerait « code envoyé » pour rien.
 */
export function configCourriel(env: Record<string, string | undefined>): ConfigCourriel | null {
  const cle = env[CLES_COURRIEL.cle]?.trim() ?? '';
  const expediteur = env[CLES_COURRIEL.expediteur]?.trim() ?? '';
  if (!cle && !expediteur) {
    if (env['NODE_ENV'] === 'production') {
      throw new Error(`${CLES_COURRIEL.cle} est obligatoire en production (codes de connexion).`);
    }
    return null;
  }
  if (!cle || !expediteur) {
    throw new Error(
      `${CLES_COURRIEL.cle} et ${CLES_COURRIEL.expediteur} vont ensemble : l'un sans l'autre n'envoie rien.`,
    );
  }
  if (!expediteur.includes('@')) {
    throw new Error(`${CLES_COURRIEL.expediteur} doit être une adresse électronique.`);
  }
  return {
    cle,
    expediteur,
    nomExpediteur: env[CLES_COURRIEL.nomExpediteur]?.trim() || 'JP',
  };
}
