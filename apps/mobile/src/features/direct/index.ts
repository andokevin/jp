/**
 * Mobile — direct (V2-4a : le direct sans la vidéo)
 *
 * L'écran de l'acheteuse (article à l'écran, « Je prends », chat), le
 * panneau de la boutique (états, articles, modération, bilan), « Mes
 * directs », « Préparer un direct », le bandeau d'accueil. Chaque écran
 * couvre chargement, vide, erreur, hors ligne.
 */

export const DOMAINE = 'direct' as const;

export { ClientDirect } from './api.js';
export { LIBELLES_DIRECT, type LibellesDirect } from './libelles.js';
export { useDirectPublic, type UseDirectPublic } from './hooks/useDirectPublic.js';
export { useDirectBoutique, type UseDirectBoutique } from './hooks/useDirectBoutique.js';
export { useMesDirects, useDirectsEnCours } from './hooks/useMesDirects.js';
export { EcranDirect } from './ecrans/EcranDirect.js';
export { EcranMesDirects } from './ecrans/EcranMesDirects.js';
export { EcranPreparerDirect } from './ecrans/EcranPreparerDirect.js';
export { EcranPanneauDirect } from './ecrans/EcranPanneauDirect.js';
export { BandeauDirects } from './composants/BandeauDirects.js';
