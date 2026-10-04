/**
 * Mobile — le profil acheteur (F0.5)
 *
 * Un écran en sections : tailles, mesures, silhouette, budget, styles,
 * couleurs. **Les règles ne sont pas ici** : elles vivent dans `@jp/identite`
 * (`profile-flow.ts`), et l'échelle des tailles dans `@jp/contracts`. Ce
 * dossier ne porte que le rendu React Native.
 */
export const DOMAINE = 'profil' as const;

export { EcranProfil } from './ecrans/EcranProfil.js';
export { useProfil, type OptionsProfil } from './hooks/useProfil.js';
