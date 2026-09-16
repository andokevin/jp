/**
 * Mobile — vérification de boutique (F0.6)
 *
 * Le parcours : deux champs, un passage de témoin vers le prestataire, puis un
 * écran de statut qui se met à jour tout seul. Les écrans de capture de la
 * pièce et du visage ne sont PAS ici — ils sont chez le prestataire
 * *(`DP-17`)*, et c'est ce qui fait qu'aucune image ne traverse l'application.
 *
 * **Les règles ne sont pas ici non plus**, elles sont dans `@jp/identite`,
 * partagées avec `apps/web`. Ce dossier ne porte que le rendu React Native.
 */
export const DOMAINE = 'verification' as const;

export { EcranVerification } from './ecrans/EcranVerification.js';
export { BanniereStudio } from './composants/blocs.js';
export { useVerification } from './hooks/useVerification.js';
