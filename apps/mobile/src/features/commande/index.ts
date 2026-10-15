/**
 * Mobile — commande
 *
 * Écrans, composants, hooks et appels API du domaine. Chaque écran couvre
 * les quatre états : chargement, vide, erreur, hors ligne.
 */

export const DOMAINE = 'commande' as const;

// F3.7 — la commande et son numéro.
export { ClientCommande } from './api.js';
export { EcranCommande } from './ecrans/EcranCommande.js';
export { EcranCommandes } from './ecrans/EcranCommandes.js';
export { useClientCommande, useCommande, useCommandes } from './hooks/useCommande.js';
export { LIBELLES_COMMANDE, type LibellesCommande } from './libelles.js';
