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

// F4.1 — le paiement par Papi.
export { usePaiement, type UsePaiement } from './hooks/usePaiement.js';
export { boutonPaiement, erreurPaiement, etapePaiement, phrasePaiement } from './paiement-vue.js';
export type { BlocPaiement } from './ecrans/EcranCommande.js';

// F3.8 — l'acheteuse annule.
export { useAnnulation, type UseAnnulation } from './hooks/useAnnulation.js';
export { annulable, consequence, erreurAnnulation, phraseAnnulee } from './annulation-vue.js';
export type { BlocAnnulation } from './ecrans/EcranCommande.js';
