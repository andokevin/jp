/**
 * Mobile — catalogue
 *
 * Écrans, composants, hooks et appels API du domaine. Chaque écran couvre
 * les quatre états : chargement, vide, erreur, hors ligne.
 *
 * F1.1 — la pile `/boutique` : ouvrir sa boutique, « Mes articles », la fiche
 * et la création express.
 */

export const DOMAINE = 'catalogue' as const;

export { ClientCatalogue } from './api.js';
export { FournisseurCatalogue, useCatalogue } from './contexte.js';
export { useBoutique, useMesArticles, useCharge, type Charge } from './hooks/useCatalogue.js';
export { EcranOuvrirBoutique, lienAffiche } from './ecrans/EcranOuvrirBoutique.js';
export { EcranMesArticles } from './ecrans/EcranMesArticles.js';
export { EcranArticle } from './ecrans/EcranArticle.js';
export { EcranExpress } from './ecrans/EcranExpress.js';
export { LIBELLES_ARTICLE, type LibellesArticle } from './libelles.js';
