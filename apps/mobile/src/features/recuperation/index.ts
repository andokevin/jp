/**
 * Mobile — récupération de compte (F0.3)
 *
 * Le formulaire et le suivi du dossier. La règle (ce qui part, ce qui
 * concorde) est dans `@jp/identite` et l'API ; ces écrans n'en réécrivent rien.
 */
export const DOMAINE = 'recuperation' as const;
export { EcranRecuperation } from './ecrans/EcranRecuperation.js';
export { EcranDossier } from './ecrans/EcranDossier.js';
