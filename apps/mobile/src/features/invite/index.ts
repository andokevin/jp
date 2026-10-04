/**
 * Mobile — invite (F0.10)
 *
 * La consultation sans compte : l'accueil invité, son bandeau, la ligne sous
 * « Je prends ». Le rangement (mode, jeton, intention) est dans
 * `noyau/invite.ts`, partagé avec le « Je prends » de F1.10.
 */
export const DOMAINE = 'invite' as const;
export { AccueilInvite } from './ecrans/AccueilInvite.js';
export { BandeauInvite } from './composants/BandeauInvite.js';
export { IndicationJePrends } from './composants/IndicationJePrends.js';
