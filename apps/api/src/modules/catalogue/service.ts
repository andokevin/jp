/**
 * Catalogue — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 */

import { boutique } from './boutique.js';
import { urlsPhoto } from './photos.js';

export const service = {
  /** F3.5 — la boutique de la session, ou 403 `BOUTIQUE_ABSENTE` (tarifs de livraison). */
  boutique: { exiger: boutique.exiger },
  /** F3.1 — les adresses d'une photo depuis sa clé de stockage (vignette du panier). */
  photo: { urls: urlsPhoto },
} as const;
