/**
 * Mobile — panier (F3.1, F3.2)
 *
 * La projection des réservations actives du compte, groupées par boutique,
 * avec les frais de livraison de l'adresse choisie. Quatre états :
 * chargement, vide, erreur, hors ligne.
 */

export const DOMAINE = 'panier' as const;

export { ClientPanier } from './api.js';
export { EcranPanier, type AdressesPanier } from './ecrans/EcranPanier.js';
export { usePanier } from './hooks/usePanier.js';
export { LIBELLES_PANIER, type LibellesPanier } from './libelles.js';
export { adresseChoisie, type LigneExpiree } from './panier-vue.js';
