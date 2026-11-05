/**
 * Mobile — partage (V2-8 : F7.11)
 *
 * La feuille de partage vers WhatsApp, Messenger et Facebook, avec l'aperçu
 * que verra la personne ; utilisée par la fiche, la vitrine et le direct.
 */
export const DOMAINE = 'partage' as const;

export { ClientPartage } from './api.js';
export { LIBELLES_PARTAGE, type LibellesPartage } from './libelles.js';
export { usePartage, type UsePartage } from './hooks/usePartage.js';
export { FeuillePartage } from './composants/FeuillePartage.js';
export type { CiblePartage } from './vue.js';
