/**
 * Le client API de l'application — construit au même endroit pour tous
 *
 * Deux arbres en ont besoin : l'accueil (`app/index.tsx`, F0.2) et la pile
 * « Mon compte » (`app/compte/_layout.tsx`, F0.11), dont l'écran de suppression
 * monte la preuve d'identité F0.2. Une seule fabrique : deux constructions à
 * la main finiraient par diverger — un libellé d'appareil ici, pas là.
 *
 * **Ce fichier importe React Native** (via `libelleAppareil`) : il n'est donc
 * pas réexporté par `noyau/index.ts`, comme `libelle-appareil.ts`.
 */
import { ClientApi, IdentityClient, type JetonEnCours } from '@jp/identite';
import type { Language } from '@jp/i18n';

import { libelleAppareil } from './libelle-appareil.js';
import { creerRafraichissement } from './rafraichissement.js';
import { secret } from './stockage.js';

/** Le jeton d'accès en mémoire — une référence React, lue à chaque requête. */
export interface ReferenceJeton {
  current: JetonEnCours | null;
}

export function creerClientApi(options: {
  readonly base: string;
  readonly langue: Language;
  /** F0.9 — `X-Data-Saver: 1` sur chaque requête quand le mode est actif. */
  readonly economieDonnees?: boolean;
  /** Remplacé en place par la rotation : personne n'a à reconstruire le client. */
  readonly jeton: ReferenceJeton;
}): ClientApi {
  const identite = new IdentityClient({ base: options.base, language: options.langue });
  return new ClientApi({
    base: options.base,
    langue: options.langue,
    economieDonnees: options.economieDonnees ?? false,
    libelleAppareil: libelleAppareil(),
    session: () => options.jeton.current,
    rafraichir: creerRafraichissement({
      client: identite,
      magasin: secret,
      surRotation: (neuf) => {
        options.jeton.current = neuf;
      },
    }),
  });
}
