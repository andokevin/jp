/**
 * Le contrat de stockage — **sans aucune dépendance à l'appareil**
 *
 * Ce fichier ne connaît ni `expo-secure-store` ni `AsyncStorage`. C'est
 * délibéré, et pour deux raisons :
 *
 *   1. **Il est éprouvable hors appareil.** Les paquets React Native ne se
 *      chargent pas dans un test Node ; une logique qui les importe n'est
 *      testable que manuellement, sur un téléphone.
 *   2. **Il rend la dépendance visible.** Une fonction qui reçoit son magasin
 *      en paramètre dit ce dont elle a besoin. Une fonction qui l'importe le
 *      cache.
 *
 * Les implémentations réelles sont dans `stockage.ts`, que **seule
 * l'application** importe.
 */

export interface Magasin {
  lire(cle: string): Promise<string | null>;
  ecrire(cle: string, valeur: string): Promise<void>;
  effacer(cle: string): Promise<void>;
}

/** Ce dont une fonction a besoin, réduit au minimum. */
export type MagasinLecture = Pick<Magasin, 'lire'>;
export type MagasinEcriture = Pick<Magasin, 'lire' | 'ecrire'>;

/**
 * Les clés, nommées une fois. Une faute de frappe perdrait une session.
 *
 * **Deux secrets depuis F0.2, et ils ne vivent pas la même vie** : le jeton
 * d'accès circule à chaque requête et expire vite ; le jeton de
 * rafraîchissement ne part que vers une route et dort dans le trousseau
 * pendant 90 jours. Les deux y sont rangés — les deux ouvrent la session.
 *
 * `hasPassword` n'est PAS un secret : c'est un fait d'affichage, lu par
 * l'écran de preuve d'identité pour savoir s'il propose un mot de passe ou
 * un code. Il va donc au magasin ordinaire. Le trousseau est pour les
 * secrets, et pour eux seuls.
 */
export const CLES = {
  token: 'jp.session.token',
  tokenExpiresAt: 'jp.session.expire',
  /** `v1.<génération>.<secret>` — le droit d'obtenir un nouveau jeton d'accès. */
  refreshToken: 'jp.session.rafraichissement',
  refreshExpiresAt: 'jp.session.rafraichissement.expire',
  /** L'identifiant de la session d'appareil, pour reconnaître sa propre ligne. */
  sessionId: 'jp.session.id',
  /** Les deux suivantes vivent dans le magasin ORDINAIRE — voir ci-dessus. */
  aUnMotDePasse: 'jp.compte.mot-de-passe',
  email: 'jp.compte.email',
  universCourant: 'jp.univers.courant',
  /** V2-1 — les recherches récentes (F8.8), en JSON, sur l'appareil seulement. */
  recherchesRecentes: 'jp.recherche.recentes',
  universVus: 'jp.univers.vus',
  fileEcritures: 'jp.hors-ligne.file',
  economieDonnees: 'jp.preference.economie',
  /** F0.9 — échéance (ms) du silence posé par la croix du bandeau « Connexion lente ». */
  economieSilence: 'jp.preference.economie.silence',
  /** F0.9 — la dernière copie réussie sur le compte : `adresse:0|1` (`syncStamp`). */
  economieSynchro: 'jp.preference.economie.synchro',
  /** La langue CHOISIE sur cet appareil (F0.8, RL-3) — absente tant qu'aucun choix explicite. */
  langue: 'jp.preference.langue',
  /** `'1'` : le dernier choix attend d'être envoyé au compte (hors ligne, échec). */
  langueEnvoi: 'jp.preference.langue.envoi',
  /**
   * F0.10 — le jeton de session invitée et son échéance, en JSON. Au
   * TROUSSEAU : il porte des réservations, c'est un secret (D1).
   */
  inviteJeton: 'jp.invite.jeton',
  /**
   * F0.14 (RD-6) — l'échéance d'un REFUS de débit (429), `{ email, at }` en
   * JSON : le décompte survit à la fermeture de l'application. La dernière
   * adresse seulement ; un envoi réussi n'y écrit rien.
   */
  otpRenvoi: 'jp.otp.renvoi',
  /** F0.3 — le numéro du dernier dossier de récupération : le suivre sans l'avoir noté. */
  recuperationDossier: 'jp.recuperation.dossier',
  /** F0.10 (RI-7) — l'intention de reprise après inscription, en JSON. */
  inviteIntention: 'jp.invite.intention',
} as const;

/**
 * La limite du trousseau du système : **2 048 octets par entrée**.
 *
 * Largement assez pour un jeton de 32 octets encodé, et beaucoup trop peu pour
 * un cache. **La contrainte impose donc le bon usage** : ce qui ne tient pas
 * dans le trousseau n'est pas un secret.
 */
export const TAILLE_MAX_SECRET = 2_000;

export function verifierTailleSecret(valeur: string): void {
  if (valeur.length > TAILLE_MAX_SECRET) {
    throw new Error(
      `Le trousseau est limité à 2 048 octets ; reçu ${valeur.length} caractères. ` +
        "Ce n'est pas un secret, c'est du cache : utilisez le magasin ordinaire.",
    );
  }
}
