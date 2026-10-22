/**
 * Mobile — notifications (lot MVP 3)
 *
 * La boîte : ce que l'API a écrit pour le compte (commande payée, expédiée,
 * annulée, message du fil de remise…), et l'écran que chaque ligne ouvre.
 */

export const DOMAINE = 'notifications' as const;

export { ClientNotifications } from './api.js';
export { EcranNotifications } from './ecrans/EcranNotifications.js';
export { useNotifications, type UseNotifications } from './hooks/useNotifications.js';
export { LIBELLES_NOTIFICATIONS, type LibellesNotifications } from './libelles.js';
export { ecranDe, libelleEntree, quand } from './vue.js';
export { activerPush, afficherAuPremierPlan, ouvrirSurAppui } from './push.js';
export { estJetonExpo, plateformePush, projetExpo } from './push-vue.js';
