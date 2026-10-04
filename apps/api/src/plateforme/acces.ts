/**
 * La liste blanche des routes ouvertes (F0.10, D3)
 *
 * **Toute route exige un compte, sauf déclaration contraire.** Une route
 * déclare son ouverture dans ses options Fastify :
 *
 *   app.post('/identite/connexion', PUBLIQUE, async (req) => …)
 *
 * La garde elle-même est dans `serveur.ts`, une seule fois, juste après la
 * lecture de l'identité : une route oubliée est donc FERMÉE, pas ouverte.
 * C'est l'inverse de l'existant F0.1, où une route était publique tant que
 * son auteur n'avait pas pensé à appeler `exigerIdentite`.
 */

/** Les trois niveaux, du plus ouvert au plus fermé. */
export const ACCES = ['public', 'invite', 'compte'] as const;
export type Acces = (typeof ACCES)[number];

declare module 'fastify' {
  interface FastifyContextConfig {
    /** Absent = `'compte'`. Voir `accesDe`. */
    acces?: Acces;
  }
}

/** Ouverte à tous : connexion, code, rafraîchissement, sonde, webhook. */
export const PUBLIQUE = { config: { acces: 'public' } } as const;

/** Un compte OU une session invitée valide (`X-Guest-Session`) — F1.10 `POST /reservations`. */
export const INVITE = { config: { acces: 'invite' } } as const;

/**
 * Le niveau d'une route. Le défaut est le point de toute la liste blanche :
 * ne rien écrire, c'est demander un compte.
 */
export function accesDe(config: { readonly acces?: Acces } | undefined): Acces {
  return config?.acces ?? 'compte';
}
