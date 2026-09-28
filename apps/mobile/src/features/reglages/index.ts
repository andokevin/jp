/**
 * Mobile — réglages
 *
 * Deux écrans, et ils ne pèsent pas le même poids dans la suite du produit :
 *
 *   · **« Appareils connectés »** appartient à F0.2 et n'en sortira pas.
 *   · **« Confirmez que c'est bien vous »** est une brique *(décision D10)* :
 *     le paiement, le retrait du portefeuille et le changement d'adresse
 *     électronique la rebrancheront telle quelle, chacun dans son sprint. Elle
 *     ne sait donc rien des appareils — elle prouve une identité et rend la
 *     main.
 *
 * S'y ajoutent, avec F0.11, les quatre écrans de « Mon compte » (A à D) et un
 * bandeau, qui lisent UN état partagé fourni par `FournisseurCompte` *(voir
 * `contexte.tsx`)*.
 *
 * **Les règles ne sont pas ici** : elles vivent dans `@jp/identite`, partagées
 * avec `apps/web`. Ce dossier ne porte que le rendu React Native.
 */
export const DOMAINE = 'reglages' as const;

export { AppareilsConnectes } from './ecrans/AppareilsConnectes.js';
export { EcranAppareils } from './ecrans/EcranAppareils.js';
export { EcranPreuveIdentite } from './ecrans/EcranPreuveIdentite.js';
export { PageReglages } from './composants/chrome.js';

// ── F0.11 — « Mon compte » ──────────────────────────────────────────────────
export { FournisseurCompte, useContexteCompte } from './contexte.js';
export { BandeauCompte } from './composants/BandeauCompte.js';
export { EcranCompte } from './ecrans/EcranCompte.js';
export { EcranDesactivation } from './ecrans/EcranDesactivation.js';
export { EcranSuppression } from './ecrans/EcranSuppression.js';
export { EcranSuppressionProgrammee } from './ecrans/EcranSuppressionProgrammee.js';
export { EcranLangue } from './ecrans/EcranLangue.js';
export { EcranEconomie } from './ecrans/EcranEconomie.js';
export { BandeauEconomie } from './composants/BandeauEconomie.js';
export { EcranBlocages } from './ecrans/EcranBlocages.js';
export { useBlocages } from './hooks/useBlocages.js';
export { EcranChangementEmail } from './ecrans/EcranChangementEmail.js';
export { useChangementEmail } from './hooks/useChangementEmail.js';
