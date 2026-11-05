/**
 * Mobile — abonnements (V2-3 : F7.1, F7.15)
 *
 * Suivre une boutique depuis sa vitrine, « Mes abonnements » (Moi), « Mes
 * abonnées » (côté boutique). Chaque écran couvre chargement, vide, erreur,
 * hors ligne.
 */
export const DOMAINE = 'abonnements' as const;

export { ClientAbonnements } from './api.js';
export { useAbonnement, type UseAbonnement } from './hooks/useAbonnement.js';
export { useMesAbonnements } from './hooks/useMesAbonnements.js';
export { useMesAbonnees } from './hooks/useMesAbonnees.js';
export { BoutonSuivre } from './composants/BoutonSuivre.js';
export { EcranMesAbonnements } from './ecrans/EcranMesAbonnements.js';
export { EcranMesAbonnees } from './ecrans/EcranMesAbonnees.js';
export { LIBELLES_ABONNEMENTS, type LibellesAbonnements } from './libelles.js';
