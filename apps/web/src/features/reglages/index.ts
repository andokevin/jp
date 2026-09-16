/**
 * Web — réglages
 *
 * **Pourquoi ces écrans existent ici alors que `apps/web` n'est pas un client
 * complet.** L'amendement du 06/09/2026 a sorti « compte » de la liste des
 * exclusions du paquet : une page ouverte depuis WhatsApp qui demanderait
 * d'installer l'application avant de pouvoir dire qui l'on est perdrait la
 * personne au premier écran. La gestion de ses propres appareils suit la même
 * logique — c'est du compte, pas du commerce. Panier, paiement et studio
 * restent dehors.
 *
 * Les règles ne sont pas ici : elles vivent dans `@jp/identite`, partagées
 * avec `apps/mobile`. Ce dossier ne porte que le rendu HTML.
 */
export const DOMAINE = 'reglages' as const;

export { AppareilsConnectes } from './screens/AppareilsConnectes.js';
export { AppareilsScreen } from './screens/AppareilsScreen.js';
export { ReverifyScreen } from './screens/ReverifyScreen.js';
export { PageReglages } from './components/chrome.js';
