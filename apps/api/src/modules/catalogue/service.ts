/**
 * Catalogue — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 */

import { boutique } from './boutique.js';
import { reduire, urlsPhoto } from './photos.js';
import { promoDe, terminerEchues } from './promotions.js';
import { retours } from './retours.js';

export const service = {
  /** F3.5 — la boutique de la session, ou 403 `BOUTIQUE_ABSENTE` (tarifs de livraison). */
  boutique: { exiger: boutique.exiger },
  /**
   * F3.1 — les adresses d'une photo depuis sa clé de stockage (vignette du
   * panier) ; F6.4 — la réduction en trois WebP sans métadonnées (photos d'un
   * signalement).
   */
  photo: { urls: urlsPhoto, reduire },
  /**
   * V2-2 (F1.9) — la promotion affichée d'un article (le panier montre le
   * prix barré) ; la fin des promotions échues (travailleur `fin-promotions`).
   */
  promo: { de: promoDe, terminerEchues },
  /** V2-7 (F7.4) — le balayage des retours en stock (travailleur `alertes-stock`). */
  retours: { prevenir: retours.prevenir },
} as const;
