/**
 * Web — vérification de boutique (F0.6)
 *
 * **Une seule page**, et c'est voulu : le parcours vit dans l'application
 * native. Le web ne porte que l'atterrissage du navigateur au retour du
 * prestataire, parce que c'est lui qui a la main à ce moment-là.
 *
 * Elle n'entre pas dans les cinq pages partageables *(voir `src/index.ts`)* :
 * un retour de vérification ne s'envoie pas dans une conversation.
 */
export const DOMAINE = 'verification' as const;

export { RetourVerification } from './screens/RetourVerification.js';
