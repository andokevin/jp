/**
 * Design — les composants partagés par toutes les fonctionnalités mobiles
 *
 * `ECONOMIE_DONNEES_PAR_DEFAUT = true` vivait ici, sans lecteur : il disait le
 * contraire de la spec F0.9 (désactivé par défaut, RE-3 : on propose, on ne
 * bascule pas). Retiré ; la préférence a désormais une seule source,
 * `noyau/EconomieContexte.tsx`.
 */
export { BadgeVerifie } from './BadgeVerifie.js';
export { ImageAdaptee } from './ImageAdaptee.js';
