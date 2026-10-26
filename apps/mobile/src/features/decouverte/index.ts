/**
 * Mobile — la découverte (F8.1 et F8.7, version pilote ; revue UX, lot B)
 *
 * Ce que l'accueil montre : les catégories, les boutiques vérifiées, les
 * nouveautés. Contrat : `@jp/contracts` › `discovery`.
 */
export const DOMAINE = 'decouverte' as const;

export { ClientDecouverte, type OptionsDecouverte } from './api.js';
export { FilDecouverte } from './composants/FilDecouverte.js';
export { useDecouverte, type EtatDecouverte, type UseDecouverte } from './hooks/useDecouverte.js';
export { LIBELLES_DECOUVERTE, type LibellesDecouverte } from './libelles.js';
export {
  ajouterNouveautes,
  nomCategorie,
  parDeux,
  requeteDecouverte,
  type DemandeDecouverte,
} from './vue.js';
