/**
 * La coquille connectée — les onglets Accueil · Panier · Commandes · Moi.
 *
 * Remplace l'accueil provisoire (treize liens au centre de l'écran) par la
 * navigation de `docs/JP_CONCEPTION_APP.md` §5.1, réduite à ce qui existe.
 */
export const DOMAINE = 'coquille' as const;

export { FournisseurConnecte, useConnecte, type Connecte, type Pastilles } from './contexte.js';
export { EcranAccueil } from './ecrans/EcranAccueil.js';
export { EcranMoi } from './ecrans/EcranMoi.js';
export { IconeAccueil, IconeCommandes, IconeMoi, IconePanier } from './composants/icones.js';
export { LIBELLES_COQUILLE, type LibellesCoquille } from './libelles.js';
export { pastille, SECTIONS_MOI, textePanier, type CleEntreeMoi, type SectionMoi } from './vue.js';
