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
export {
  useClientCommande,
  useCommande,
  useCommandeBoutique,
  useCommandes,
  useCommandesBoutique,
  useBordereau,
} from './hooks/useCommande.js';
export { LIBELLES_COMMANDE, type LibellesCommande } from './libelles.js';

// F4.1 — le paiement par Papi.
export { usePaiement, type UsePaiement } from './hooks/usePaiement.js';
export {
  boutonPaiement,
  erreurPaiement,
  etapePaiement,
  mvolaPropose,
  phrasePaiement,
} from './paiement-vue.js';
export type { BlocPaiement } from './ecrans/EcranCommande.js';

// F3.8 — l'acheteuse annule.
export { useAnnulation, type UseAnnulation } from './hooks/useAnnulation.js';
export { annulable, consequence, erreurAnnulation, phraseAnnulee } from './annulation-vue.js';
export type { BlocAnnulation } from './ecrans/EcranCommande.js';

// F3.9 — la boutique annule.
export { useAnnulationBoutique } from './hooks/useAnnulationBoutique.js';
export {
  annulableBoutique,
  compteAnnulations,
  consequenceBoutique,
  saisieBoutique,
} from './annulation-vue.js';

// F5.2 — la frise de livraison.
export { useLivraison } from './hooks/useLivraison.js';
export { actionBoutique, etapesFrise, receptionProposee, dateHeure } from './frise-vue.js';
export type { EtapeFrise } from './frise-vue.js';
export type { BlocLivraison } from './ecrans/EcranCommande.js';

// F5.1 — le bordereau.
export { EcranBordereau } from './ecrans/EcranBordereau.js';
export { adresseBordereau, ligneBordereau, telephoneBordereau } from './bordereau-vue.js';

// F5.11 — le fil de remise.
export { EcranRemise } from './ecrans/EcranRemise.js';
export { useRemise, type UseRemise } from './hooks/useRemise.js';
export {
  erreurRemise,
  etatPoint,
  heuresDisponibles,
  joursProposes,
  moment,
  nomAutre,
  phrasePoint,
  remiseOuverte,
  saisiePoint,
} from './remise-vue.js';

// F5.9 — la livraison annoncée à l'achat.
export { texteAnnonce } from './commande-vue.js';
