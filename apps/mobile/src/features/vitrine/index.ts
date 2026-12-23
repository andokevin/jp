/**
 * Mobile — vitrine publique (F1.11, puis F1.19)
 *
 * Ce qu'une acheteuse voit d'une boutique, avec ou sans compte : l'en-tête,
 * la grille, les avis, les directs, la fiche publique d'un article.
 */

export const DOMAINE = 'vitrine' as const;

export { ClientVitrine, type OptionsVitrine } from './api.js';
export { LIBELLES_VITRINE, type LibellesVitrine } from './libelles.js';
export {
  ajouterPage,
  colonnes,
  depuis,
  initiale,
  lienVitrine,
  MEMOIRE,
  MemoireVitrines,
  ONGLETS,
  type Onglet,
} from './vue.js';
export {
  useClientVitrine,
  useClientFiche,
  useFiche,
  useOnglet,
  useVitrine,
  type Lecture,
} from './hooks/useVitrine.js';
export { EcranVitrine } from './ecrans/EcranVitrine.js';
export { VignetteArticle } from './composants/VignetteArticle.js';
export { EcranFichePublique } from './ecrans/EcranFichePublique.js';
export { PrixArticle } from './composants/PrixArticle.js';
