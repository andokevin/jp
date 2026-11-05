/**
 * @jp/contracts — la source unique du contrat API
 *
 * Ni le serveur ni les clients ne redéclarent un type de requête ou de
 * réponse. Tout part d’ici.
 */

export * from './common.js';
export * from './universes.js';
/**
 * ⚠ `auth` EST le contrat du domaine `identite` — inscription, code à usage
 * unique, session, rotation, profil, appareils connectés.
 *
 * Le nom ne correspond pas au domaine, et c'est une dette assumée : le
 * namespace est utilisé dans vingt-cinq fichiers des trois applications, et le
 * renommer coûterait plus qu'il ne clarifierait aujourd'hui.
 *
 * Il exista un `identity.ts` vide à côté, qui s'annonçait « Contrat — identite »
 * sans rien contenir. Il a été supprimé : un fichier qui ment sur son contenu
 * envoie chercher au mauvais endroit, ce qui est pire que son absence.
 */
export * as auth from './auth.js';
export * as catalog from './catalog.js';
export * as stock from './stock.js';
export * as order from './order.js';
export * as payment from './payment.js';
export * as escrow from './escrow.js';
export * as shipping from './shipping.js';
export * as content from './content.js';
export * as creator from './creator.js';
export * as loyalty from './loyalty.js';
export * as promotion from './promotion.js';
export * as event from './event.js';
export * as dispute from './dispute.js';
export * as moderation from './moderation.js';
export * as notification from './notification.js';
export * as exploitation from './exploitation.js';
export * as verification from './verification.js';
export * as shop from './shop.js';
export * as account from './account.js';
export * as profile from './profile.js';
export * as settings from './settings.js';
export * as guest from './guest.js';
export * as block from './block.js';
export * as recovery from './recovery.js';
export * as emailChange from './email-change.js';
export * as phone from './phone.js';
export * as article from './article.js';
export * as category from './category.js';
export * as reservation from './reservation.js';
export * as storefront from './storefront.js';
export * as discovery from './discovery.js';
export * as follow from './follow.js';
export * as live from './live.js';
export * as feed from './feed.js';
export * as question from './question.js';
export * as restock from './restock.js';
export * as referral from './referral.js';
export * as measure from './measure.js';
export * as dashboard from './dashboard.js';
export * as share from './share.js';
export * as address from './address.js';
export * as cart from './cart.js';
export * as legal from './legal.js';
