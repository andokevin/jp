/**
 * Mobile — la découverte (F8.1 et F8.7, version pilote ; revue UX, lot B)
 *
 * Ce que l'accueil montre : les catégories, les boutiques vérifiées, les
 * nouveautés. Contrat : `@jp/contracts` › `discovery`.
 */
export const DOMAINE = 'decouverte' as const;

export { ClientDecouverte, type OptionsDecouverte } from './api.js';
export { FilDecouverte, type RechercheDecouverte } from './composants/FilDecouverte.js';
export { useDecouverte, type EtatDecouverte, type UseDecouverte } from './hooks/useDecouverte.js';
export { LIBELLES_DECOUVERTE, type LibellesDecouverte } from './libelles.js';
export {
  ajouterNouveautes,
  ajouterRecente,
  basculer,
  estFiltre,
  FILTRES_VIDES,
  lirePrix,
  lireRecentes,
  nombreFiltres,
  nomCategorie,
  parDeux,
  requeteDecouverte,
  type DemandeDecouverte,
  type Filtres,
} from './vue.js';
