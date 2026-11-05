/**
 * Mobile — alertes « Prévenez-moi quand ça revient » (V2-7 : F7.4)
 *
 * La feuille d'une taille épuisée (depuis la fiche) et « Mes alertes de
 * retour » (Moi).
 */
export const DOMAINE = 'alertes' as const;

export { ClientAlertes } from './api.js';
export { LIBELLES_ALERTES, type LibellesAlertes } from './libelles.js';
export { useAlerteVariante, type UseAlerteVariante } from './hooks/useAlerteVariante.js';
export { useMesAlertes } from './hooks/useMesAlertes.js';
export { FeuilleAlerte } from './composants/FeuilleAlerte.js';
export { EcranMesAlertes } from './ecrans/EcranMesAlertes.js';
