/**
 * Catalogue — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 */

import { boutique } from './boutique.js';
import { reduire, urlsPhoto } from './photos.js';

export const service = {
  /** F3.5 — la boutique de la session, ou 403 `BOUTIQUE_ABSENTE` (tarifs de livraison). */
  boutique: { exiger: boutique.exiger },
  /**
   * F3.1 — les adresses d'une photo depuis sa clé de stockage (vignette du
   * panier) ; F6.4 — la réduction en trois WebP sans métadonnées (photos d'un
   * signalement).
   */
  photo: { urls: urlsPhoto, reduire },
} as const;
