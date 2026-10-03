/**
 * Les codes d'erreur dont le CLIENT raisonne — F0.2
 *
 * **Ils sont recopiés du serveur, et c'est assumé.** `apps/api` ne peut pas
 * être importé depuis un paquet partagé : la dépendance irait dans le mauvais
 * sens, et le client embarquerait Fastify et Prisma pour lire quatre chaînes.
 *
 * Ce qui protège la recopie, ce n'est pas un commentaire : ce sont les tests
 * d'API qui exercent ces mêmes codes de bout en bout *(`identite-routes.test.ts`)*.
 * Un code renommé d'un seul côté y tombe.
 *
 * **Le client ne raisonne que sur le CODE, jamais sur le message.** Le message
 * est déjà traduit par le serveur, dans la langue annoncée à l'envoi ; le
 * comparer serait comparer une traduction.
 */

export const CODES = {
  /** Jeton d'accès absent, périmé, ou session révoquée. Déclenche une rotation. */
  nonAuthentifie: 'NON_AUTHENTIFIE',
  /** Jeton de rafraîchissement rejoué hors grâce : la session est morte, définitivement. */
  rejeuDetecte: 'REJEU_DETECTE',
  /** 403 sur une coupure d'appareil : il manque une preuve d'identité récente *(R-C17)*. */
  reverificationRequise: 'REVERIFICATION_REQUISE',
  /** Mauvais mot de passe ou mauvais code à la re-vérification. */
  identifiantsIncorrects: 'IDENTIFIANTS_INCORRECTS',
} as const;

/** Le code d'une enveloppe d'erreur du serveur, ou `null` si ce n'en est pas une. */
export function codeDe(erreur: unknown): string | null {
  const e = erreur as { code?: unknown } | null;
  return typeof e?.code === 'string' ? e.code : null;
}

/**
 * Faut-il redemander une preuve d'identité avant de rejouer cette requête ?
 *
 * 403 et non 401 : le compte EST authentifié. Le distinguer importe — un 401
 * renverrait à l'écran de connexion et ferait perdre la session, là où il ne
 * manque qu'une preuve *supplémentaire*.
 */
export function estReverificationRequise(erreur: unknown): boolean {
  return codeDe(erreur) === CODES.reverificationRequise;
}

/** Une réutilisation de jeton détectée — le seul cas qui explique POURQUOI à l'écran. */
export function estRejeuDetecte(erreur: unknown): boolean {
  return codeDe(erreur) === CODES.rejeuDetecte;
}
