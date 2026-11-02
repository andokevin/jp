/**
 * Mobile — catalogue
 *
 * Écrans, composants, hooks et appels API du domaine. Chaque écran couvre
 * les quatre états : chargement, vide, erreur, hors ligne.
 *
 * F1.1 — la pile `/boutique` : ouvrir sa boutique, « Mes articles », la fiche
 * et la création express. F1.2 — la grille de variantes, ouverte depuis la
 * fiche. F1.6 — l'écran « Stock ». F1.7 — la pastille et les actions d'état, le
 * choix de catégorie.
 */

export const DOMAINE = 'catalogue' as const;

export { ClientCatalogue } from './api.js';
export { FournisseurCatalogue, useCatalogue } from './contexte.js';
export {
  useBoutique,
  useCategories,
  useMesArticles,
  useTableauDeBord,
  useArgent,
  useRetraits,
  useCharge,
  type Charge,
} from './hooks/useCatalogue.js';
export { EcranOuvrirBoutique, lienAffiche } from './ecrans/EcranOuvrirBoutique.js';
export { EcranMesArticles } from './ecrans/EcranMesArticles.js';
export { EcranArticle } from './ecrans/EcranArticle.js';
export { EcranExpress } from './ecrans/EcranExpress.js';
export { EcranGrille } from './ecrans/EcranGrille.js';
export { EcranStock } from './ecrans/EcranStock.js';
export { EcranPresentation } from './ecrans/EcranPresentation.js';
export { EcranDelai, JOURS_DELAI } from './ecrans/EcranDelai.js';
export { EcranArgent } from './ecrans/EcranArgent.js';
export {
  blocageRetrait,
  fauteMontant,
  libelleMouvement,
  lireMontant,
  montantArgent,
  statutRetrait,
} from './argent-vue.js';
export { messageErreur } from './erreur.js';
export { useAjoutPhotos } from './hooks/useAjoutPhotos.js';
export { EcranCategorie } from './ecrans/EcranCategorie.js';
export { PastilleEtat } from './composants/PastilleEtat.js';
export { LIBELLES_ARTICLE, type LibellesArticle } from './libelles.js';
