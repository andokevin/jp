/**
 * Les catalogues de messages
 *
 * **Un seul objet, les trois langues côte à côte.** Deux fichiers séparés
 * dérivent : on ajoute une clé dans l'un, on oublie l'autre, et le trou ne se
 * voit qu'en production. Ici, une clé manquante fait échouer la compilation —
 * `CATALOGS` est contraint à `Record<Language, Messages>`.
 *
 * Le contenu est volontairement maigre : ce sont les messages transverses dont
 * la plateforme (`S3`) a besoin. Chaque domaine apportera les siens avec sa
 * fonctionnalité. Un message sans code qui l'affiche est du poids mort.
 *
 * **Convention de clé** : `domaine.chose_precise`. Jamais de message générique
 * du genre « une erreur est survenue » : un refus sans motif ni action possible
 * est un défaut, pas une simplification.
 */
import { DEFAULT_LANGUAGE, type Language } from './languages.js';

const EN = {
  // ── Transverse ────────────────────────────────────────────────────────────
  'error.invalid_request': 'Some information is missing or incorrect.',
  'error.unauthenticated': 'Please sign in to continue.',
  'error.unauthorized': 'You do not have access to this.',
  'error.not_found': 'This no longer exists.',
  'error.conflict': 'Someone changed this while you were working on it.',
  'error.rate_limited': 'Too many attempts. Try again in {duration}.',
  'error.offline': 'No connection. Your changes are saved and will be sent.',
  'error.unavailable': 'The service is briefly unavailable. Try again shortly.',

  // ── Idempotence (RB10) ────────────────────────────────────────────────────
  'error.idempotency_key_missing': 'This request must carry an idempotency key.',
  'error.idempotency_key_reused': 'This key was already used for another request.',

  // ── Code à usage unique (R-C5 à R-C10) ───────────────────────────────────
  'otp.sent': 'We sent a 6-digit code to {email}.',
  'otp.expired': 'This code has expired. Request a new one.',
  'otp.invalid': 'This code is not correct. {remaining} attempts left.',
  'otp.exhausted': 'Too many wrong attempts. Request a new code.',

  // ── États d'écran (les quatre, imposés par le design system) ──────────────
  'state.loading': 'Loading…',
  'state.empty': 'Nothing here yet.',
  'state.error': 'Could not load. Tap to retry.',
  'state.offline': 'Offline — showing what we last saved.',

  // ── Erreurs spécifiques à l'identité (Ajouté pour F0.1) ───────────────────
  'error.otp_invalid': 'This code is not correct. {remaining} attempts left.',
  'error.otp_expired': 'This code has expired. Request a new one.',
  'error.otp_attempts_exhausted': 'Too many wrong attempts. Request a new code.',
  'error.otp_rate_limited': 'Too many requests. Try again in {duration}.',
  'error.email_already_used': 'This email is already in use.',
  // F0.3 (RR-6) — le motif d'un refus de récupération : il ne dit pas quel point a échoué.
  'recovery.rejected':
    'The information you gave does not match the history of this account closely enough.',
  'error.invalid_credentials': 'Email or password is incorrect.',
  // F0.16 — téléphone.
  'error.phone_absent': 'Enter your phone number first.',
  'error.sms_unavailable': 'The SMS could not be sent. You can continue without it.',
  'sms.phone_code': 'JP: your code is {code}. It expires in {minutes} min.',
  // F0.15 — changement d'adresse email.
  'notification.email_change.title': 'Your JP email address was changed',
  'notification.email_change.body':
    'Your account now uses {email}. Not you? Restore your address within 7 days with the link below.',
  'error.email_change_absent': 'This request is no longer valid. Start again.',
  'error.email_unavailable': 'This address cannot be used. Choose another one.',
  'error.contest_invalid': 'This link is no longer valid. Recover your account instead.',
  'error.invalid_external_token': 'The external token is invalid.',
  'error.email_unverified': 'Please verify your email before continuing.',

  // ── Session longue et multi-appareil (F0.2) ───────────────────────────────
  'error.token_replayed': 'For your security, this session was closed. Please sign in again.',
  'error.reverification_required': 'Confirm your identity to continue.',

  // ── Vérification boutique (F0.6) — spec fonctionnelle §6.2 ──────────────
  'verification.deja_validee': 'Your shop is already verified. You can start selling.',
  'verification.refus_definitif':
    'Selling on JP is reserved for adults. You can keep buying, following shops and commenting.',
  'verification.msisdn_invalide':
    'Enter a 10-digit Mobile Money number starting with 0, for example 034 12 345 67.',
  'verification.prestataire_indisponible':
    'Verification is briefly unavailable. Nothing was lost: try again in a few minutes.',
  'verification.motif_obligatoire': 'Write down why you need to see this document.',

  // ── Compte : désactivation et suppression (F0.11) ────────────────────────
  'compte.confirmation_invalide': 'Type the requested word exactly to confirm.',
  'compte.suppression_bloquee': 'Your account cannot be deleted yet. See what to settle first.',
  'compte.suppression_absente': 'There is no deletion to cancel.',
  'compte.suspendu': 'Your account was suspended by JP: you cannot change it yourself.',
  // ── Catalogue (F1.1) ─────────────────────────────────────────────────────
  'error.shop_absent': 'Open your shop on JP first.',
  'error.buyer_account': 'This account buys on JP. A shop needs its own account.',
  'error.universe_closed': 'This universe is not open yet.',
  'error.photo_invalid': 'This photo cannot be read. Choose another one.',
  'error.photo_unavailable': 'A photo is missing. Send it again.',
  'error.variant_reserved':
    '{variant}: {reserved} reserved by buyers, the quantity cannot go lower.',
  'error.stock_changed': 'The stock changed meanwhile: {current} now. Check it, then save again.',
  'stock.alert_low': '{article}: only {available} left',
  'stock.alert_out': '{article}: sold out',
  'stock.alert_body': 'Restock it or update the quantity in Stock.',
  'error.article_incomplete': 'Complete the item before publishing it.',
  'error.transition_forbidden': 'This item cannot take this state.',
  'error.promotion_running': 'A promotion is running. Stop it to change the price.',
  'error.follow_self': 'You cannot follow your own shop.',
  'error.referral_self': 'You cannot use your own code.',
  'error.referral_already': 'You already have a sponsor.',
  'error.referral_too_late': 'This code is for a first order or first sale.',
  'error.referral_no_shop': 'This code is for shops: open yours first.',
  'error.promotions_too_many': 'Ten promotions at most at once. Stop one first.',
  'error.question_self': 'You cannot ask about your own item.',
  'error.restock_available': 'This size is available: take it now.',
  'error.live_already_running': 'Another live is running. End it first.',
  'error.live_wrong_state': 'This live cannot do that now.',
  'error.live_closed': 'This live is not running.',
  // F1.10 — réservation.
  'error.stock_insufficient': 'Sorry, only {available} left.',
  'error.reservation_unavailable': 'This item cannot be reserved right now.',
  'error.order_nothing': 'Nothing from this shop is reserved for you any more.',
  'error.order_not_deliverable': 'This shop does not deliver to this address.',
  'error.order_in_payment': 'A payment is already in progress for this shop.',
  'error.order_transition': 'This order cannot go from {from} to {to}.',
  'error.order_changed': 'This order has just changed; reload it.',
  'error.order_already_shipped': 'Already shipped: ask for a return instead.',
  'error.handover_closed': 'This thread is closed: you can only read it.',
  'error.handover_agreed': 'The handover point is agreed: it no longer changes.',
  'error.handover_own_proposal': 'The other party must accept your proposal.',
  'error.handover_changed': 'The proposal has just changed; read it again.',
  'error.handover_time': 'Choose a time within the next 60 days.',
  'error.dispute_not_possible': 'Nothing has shipped yet: cancel the order instead.',
  'error.dispute_already_open': 'A report is already open for this order.',
  'error.dispute_closed': 'This report is settled: you can only read it.',
  'error.dispute_proposal_shop': 'Only the shop can propose a solution.',
  'error.dispute_resolve_buyer': 'Only the buyer can say it is settled.',
  'error.review_not_possible': 'Confirm receipt before leaving a review.',
  'error.review_already': 'You have already reviewed this order.',
  'error.payment_provider_unavailable': 'Payment is unavailable right now. Try again shortly.',
  'error.order_not_payable': 'This order can no longer be paid.',
  'error.order_reservation_expired': 'Your reservation has expired. Order again from your cart.',
  'error.payment_notification_refused': 'Notification refused.',
  'error.reservation_over': 'This reservation is already over.',
  'error.reservation_paying': 'A payment is under way: cannot cancel.',
  'error.payment_unavailable': 'This shop cannot take payments yet.',
  'error.measurements_invalid': 'Check the measurements.',
  'error.addresses_too_many': 'At most {max} addresses: delete one first.',
  'preview.open': 'Open in JP',
  'preview.shop_fallback': 'Shop on JP',
  'preview.live_now': '{shop} is live',
  'preview.live_now_desc': 'Live now on JP: watch it and buy.',
  'preview.live_soon': 'Upcoming live on JP: open the app to be reminded.',
  'preview.gone_title': 'This is no longer available',
  'preview.gone_body': 'Discover other pieces on JP.',
  'preview.unknown_title': 'This link no longer exists',
  'notification.reservation_expired.title': 'Your reservation has expired',
  'notification.reservation_expired.body': '{article} may still be available.',
  'notification.reservation_yours.title': 'It is yours',
  'notification.reservation_yours.body': '{article} is reserved for you. Pay before it expires.',
  'notification.order_paid.title': 'Payment received',
  'notification.order_paid.body': 'Order #{number} is paid. {shop} is preparing it.',
  'notification.order_received.title': 'New paid order',
  'notification.order_received.body': 'Order #{number} is paid: prepare it.',
  'notification.order_refund_due.title': 'Order cancelled',
  'notification.order_refund_due.body': 'Order #{number} sold out before payment: JP refunds you.',
  'notification.order_cancelled_buyer.title': 'Order cancelled',
  'notification.order_cancelled_buyer.body': 'The buyer cancelled order #{number}.',
  'notification.order_cancelled_shop.title': 'Order cancelled by the shop',
  'notification.order_cancelled_shop.body': 'Order #{number} is cancelled: JP refunds you.',
  'notification.order_preparing.title': 'Being prepared',
  'notification.order_preparing.body': 'The shop is preparing order #{number}.',
  'notification.order_shipped.title': 'Shipped',
  'notification.order_shipped.body': 'The shop says order #{number} has left.',
  'notification.order_delivered.title': 'Delivered',
  'notification.order_delivered.body': 'The shop says order #{number} is delivered.',
  'notification.order_confirmed.title': 'Received',
  'notification.order_confirmed.body': 'The buyer received order #{number}.',
  'notification.handover_message.title': 'New message',
  'notification.handover_message.body': 'About the handover of order #{number}.',
  'email.code.subject': '{code} is your JP code',
  'email.code.body':
    'Your code: {code}\nIt is valid for {minutes} minutes. If you did not ask for it, ignore this message.',
  'notification.handover_proposed.title': 'Handover proposed',
  'notification.handover_proposed.body': 'A place and time for #{number}: reply.',
  'notification.handover_agreed.title': 'Handover agreed',
  'notification.handover_agreed.body': 'Place and time of #{number} agreed.',
  'notification.dispute_opened.title': 'Problem reported',
  'notification.dispute_opened.body': 'The buyer reported a problem on #{number}.',
  'notification.dispute_message.title': 'New message',
  'notification.dispute_message.body': 'About the problem on order #{number}.',
  'notification.dispute_proposal.title': 'Solution proposed',
  'notification.dispute_proposal.body': 'The shop proposes a solution for #{number}.',
  'notification.dispute_resolved.title': 'Problem settled',
  'notification.dispute_resolved.body': 'The buyer says #{number} is settled.',
  'notification.review_received.title': 'New review',
  'notification.review_received.body': 'Order #{number} rated {note}/5.',
  'notification.follow_new.title': 'New arrivals at {shop}',
  'notification.referral_voucher.title': 'A {amount} Ar voucher for you',
  'notification.referral_voucher.body':
    'Your friend got her first order. It applies to your next order ({days} days).',
  'notification.referral_shop.title': 'Your invited shop made its first sale',
  'notification.referral_shop.body': 'JP’s commission on your sales is halved for {days} days.',
  'notification.question_new.title': 'A new question on {article}',
  'notification.restock.title': 'Back in stock: {article}',
  'notification.restock.body': '{variant} is available again. First come, first served.',
  'notification.question_new.body': '{text}',
  'notification.question_reply.title': '{shop} answered your question',
  'notification.question_reply.body': '{text}',
  'notification.follow_new.body': '{article} — {price} Ar',
  'notification.follow_live.title': '{shop} is live',
  'notification.follow_live.body': '{title} — join now',
  'notification.follow_promo.title': 'Promotion at {shop}',
  'notification.follow_promo.body': '{article}: −{percent} %, now {price} Ar',
  'notification.shop_promo.title': '{shop}: {offer}',
  'notification.shop_promo.body': 'Until {date}. Tap to see the items.',
  'notification.follow_promos.title': '{count} shops you follow are on sale',
  'notification.follow_promos.body': 'Open each shop to see its offers.',
  'promotion.offer.percentage': '−{value} %',
  'promotion.offer.amount': '−{value} Ar per item',
  'promotion.offer.free_shipping': 'Free delivery',
  'notification.tier_up.title': 'You are now {tier} at {shop}',
  'notification.tier_up.body': 'Thank you for your orders.',
  'notification.tier_ending.title': 'Your {tier} status at {shop} ends soon',
  'notification.tier_ending.body': 'One order before {date} keeps it.',
  'notification.payout_sent.title': 'Payout sent',
  'notification.payout_sent.body': 'JP sent you {amount} Ar (ref. {reference}).',
  'notification.refund_sent.title': 'Refund sent',
  'notification.refund_sent.body': 'JP refunded {amount} Ar (ref. {reference}).',
  'catalogue.provisional_name': 'Item of {date}',
} as const;

type Messages = Record<keyof typeof EN, string>;

const FR: Messages = {
  // ── Transverse ────────────────────────────────────────────────────────────
  'error.invalid_request': 'Une information manque ou est incorrecte.',
  'error.unauthenticated': 'Connectez-vous pour continuer.',
  'error.unauthorized': "Vous n'avez pas accès à ceci.",
  'error.not_found': "Ceci n'existe plus.",
  'error.conflict': "Quelqu'un a modifié ceci pendant que vous y travailliez.",
  'error.rate_limited': 'Trop de tentatives. Réessayez dans {duration}.',
  'error.offline': 'Pas de connexion. Vos modifications sont gardées.',
  'error.unavailable': 'Service indisponible un instant. Réessayez.',

  // ── Idempotence (RB10) ────────────────────────────────────────────────────
  'error.idempotency_key_missing': "Cette requête doit porter une clé d'idempotence.",
  'error.idempotency_key_reused': 'Cette clé a déjà servi pour une autre requête.',

  // ── Code à usage unique (R-C5 à R-C10) ───────────────────────────────────
  'otp.sent': 'Code à 6 chiffres envoyé à {email}.',
  'otp.expired': 'Ce code a expiré. Demandez-en un nouveau.',
  'otp.invalid': 'Ce code est incorrect. {remaining} essais restants.',
  'otp.exhausted': 'Trop d’essais incorrects. Demandez un nouveau code.',

  // ── États d'écran ─────────────────────────────────────────────────────────
  'state.loading': 'Chargement…',
  'state.empty': 'Rien ici pour le moment.',
  'state.error': 'Chargement échoué. Réessayer.',
  'state.offline': 'Hors ligne — voici ce qui était enregistré.',

  // ── Erreurs spécifiques à l'identité (Ajouté pour F0.1) ───────────────────
  'error.otp_invalid': 'Ce code est incorrect. {remaining} essais restants.',
  'error.otp_expired': 'Ce code a expiré. Demandez-en un nouveau.',
  'error.otp_attempts_exhausted': 'Trop d’essais incorrects. Demandez un nouveau code.',
  'error.otp_rate_limited': 'Trop de demandes. Réessayez dans {duration}.',
  'error.email_already_used': 'Adresse e-mail déjà utilisée.',
  'recovery.rejected':
    'Les informations fournies ne correspondent pas assez à l’historique de ce compte.',
  'error.invalid_credentials': 'E-mail ou mot de passe incorrect.',
  'error.phone_absent': 'Saisissez d’abord votre numéro.',
  'error.sms_unavailable': 'Le SMS n’a pas pu partir. Vous pouvez continuer sans.',
  'sms.phone_code': 'JP : votre code est {code}. Il expire dans {minutes} min.',
  'error.email_change_absent': 'Cette demande n’est plus valable. Recommencez.',
  'notification.email_change.title': 'L’adresse de votre compte JP a changé',
  'notification.email_change.body':
    'Votre compte utilise maintenant {email}. Pas vous ? Remettez votre adresse sous 7 jours par le lien ci-dessous.',
  'error.email_unavailable': 'Adresse inutilisable. Choisissez-en une autre.',
  'error.contest_invalid': 'Ce lien n’est plus valable. Récupérez plutôt votre compte.',
  'error.invalid_external_token': 'Le jeton externe est invalide.',
  'error.email_unverified': 'Vérifiez votre e-mail avant de continuer.',

  // ── Session longue et multi-appareil (F0.2) ───────────────────────────────
  'error.token_replayed': 'Par sécurité, cette session a été fermée. Reconnectez-vous.',
  'error.reverification_required': 'Confirmez votre identité pour continuer.',

  // ── Vérification boutique (F0.6) ──────────────────────────────────────────
  'verification.deja_validee': 'Votre boutique est déjà vérifiée. Vous pouvez mettre en vente.',
  'verification.refus_definitif':
    'La vente sur JP est réservée aux majeurs. Vous pouvez toujours acheter, suivre et commenter.',
  'verification.msisdn_invalide':
    'Indiquez un numéro Mobile Money de 10 chiffres commençant par 0, par exemple 034 12 345 67.',
  'verification.prestataire_indisponible':
    'La vérification est momentanément indisponible. Rien n’est perdu : réessayez dans quelques minutes.',
  'verification.motif_obligatoire': 'Écrivez pourquoi vous devez consulter cette pièce.',

  // ── Compte : désactivation et suppression (F0.11) ────────────────────────
  'compte.confirmation_invalide': 'Tapez exactement le mot demandé pour confirmer.',
  'compte.suppression_bloquee':
    'Suppression impossible pour l’instant. Voyez ce qu’il reste à régler.',
  'compte.suppression_absente': 'Il n’y a aucune suppression à annuler.',
  'compte.suspendu': 'Votre compte est suspendu par JP : vous ne pouvez pas le modifier.',
  'error.shop_absent': 'Ouvrez d’abord votre boutique.',
  'error.buyer_account': 'Ce compte achète sur JP. Une boutique a son propre compte.',
  'error.universe_closed': 'Cet univers n’est pas encore ouvert.',
  'error.photo_invalid': 'Photo illisible. Choisissez-en une autre.',
  'error.photo_unavailable': 'Une photo manque. Renvoyez-la.',
  'error.variant_reserved': '{variant} : {reserved} réservée(s) par des clientes, pas moins.',
  'error.stock_changed':
    'Le stock a changé entre-temps : {current} maintenant. Vérifiez, puis enregistrez.',
  'stock.alert_low': '{article} : plus que {available}',
  'stock.alert_out': '{article} : en rupture',
  'stock.alert_body': 'Réassortez ou corrigez la quantité dans Stock.',
  'error.article_incomplete': 'Complétez la fiche avant de la mettre en ligne.',
  'error.transition_forbidden': 'Cet état n’est pas possible ici.',
  'error.promotion_running': 'Une promotion est en cours. Arrêtez-la pour changer le prix.',
  'error.follow_self': 'Impossible de suivre votre boutique.',
  'error.referral_self': 'Ce code est le vôtre.',
  'error.referral_already': 'Vous avez déjà une marraine.',
  'error.referral_too_late': 'Ce code vaut avant la 1re commande ou vente.',
  'error.referral_no_shop': 'Code de boutique : ouvrez la vôtre d’abord.',
  'error.promotions_too_many': 'Dix promotions au plus à la fois. Arrêtez-en une.',
  'error.question_self': 'Pas de question sur votre propre article.',
  'error.restock_available': 'Cette taille est disponible : prenez-la.',
  'error.live_already_running': 'Un autre direct tourne. Arrêtez-le d’abord.',
  'error.live_wrong_state': 'Ce direct ne peut pas faire cela.',
  'error.live_closed': 'Ce direct n’est pas en cours.',
  'error.stock_insufficient': 'Désolé, plus que {available}.',
  'error.reservation_unavailable': 'Impossible de réserver cet article.',
  'error.order_nothing': 'Plus rien de cette boutique n’est réservé pour vous.',
  'error.order_not_deliverable': 'Cette boutique ne livre pas à cette adresse.',
  'error.order_in_payment': 'Un paiement est déjà en cours pour cette boutique.',
  'error.order_transition': 'Commande : passage de {from} à {to} impossible.',
  'error.order_changed': 'Cette commande vient de changer ; rechargez-la.',
  'error.order_already_shipped': 'Déjà expédiée : demandez plutôt un retour.',
  'error.handover_closed': 'Ce fil est clos : il se lit seulement.',
  'error.handover_agreed': 'Le point de remise est convenu : il ne change plus.',
  'error.handover_own_proposal': 'C’est à l’autre partie d’accepter.',
  'error.handover_changed': 'La proposition vient de changer : relisez-la.',
  'error.handover_time': 'Choisissez un moment dans les 60 jours.',
  'error.dispute_not_possible': 'Rien n’est parti : annulez plutôt la commande.',
  'error.dispute_already_open': 'Un signalement est déjà ouvert ici.',
  'error.dispute_closed': 'Ce signalement est réglé : il se lit seulement.',
  'error.dispute_proposal_shop': 'Seule la boutique propose une solution.',
  'error.dispute_resolve_buyer': 'Seule l’acheteuse dit que c’est réglé.',
  'error.review_not_possible': 'Confirmez la réception avant de noter.',
  'error.review_already': 'Vous avez déjà noté cette commande.',
  'error.payment_provider_unavailable': 'Paiement indisponible pour l’instant. Réessayez bientôt.',
  'error.order_not_payable': 'Cette commande ne peut plus être payée.',
  'error.order_reservation_expired': 'Votre réservation a expiré. Recommandez depuis le panier.',
  'error.payment_notification_refused': 'Notification refusée.',
  'error.reservation_over': 'Cette réservation est terminée.',
  'error.reservation_paying': 'Paiement en cours : pas d’annulation.',
  'error.payment_unavailable': 'Cette boutique n’encaisse pas encore.',
  'error.measurements_invalid': 'Vérifiez les mesures.',
  'error.addresses_too_many': '{max} adresses au plus : supprimez-en une d’abord.',
  'preview.open': 'Ouvrir dans JP',
  'preview.shop_fallback': 'Boutique sur JP',
  'preview.live_now': '{shop} est en direct',
  'preview.live_now_desc': 'En direct sur JP : regardez et achetez.',
  'preview.live_soon': 'Direct à venir sur JP : ouvrez l’app pour être prévenue.',
  'preview.gone_title': 'Ce n’est plus disponible',
  'preview.gone_body': 'Découvrez d’autres pièces sur JP.',
  'preview.unknown_title': 'Ce lien n’existe plus',
  'notification.reservation_expired.title': 'Réservation expirée',
  'notification.reservation_expired.body': '{article} est peut-être encore là.',
  'notification.reservation_yours.title': 'C’est pour vous',
  'notification.reservation_yours.body': '{article} vous est réservé. Payez vite.',
  'notification.order_paid.title': 'Paiement reçu',
  'notification.order_paid.body': 'La commande #{number} est payée. {shop} la prépare.',
  'notification.order_received.title': 'Nouvelle commande payée',
  'notification.order_received.body': 'Commande #{number} payée : préparez-la.',
  'notification.order_refund_due.title': 'Commande annulée',
  'notification.order_refund_due.body': '#{number} épuisée avant paiement : JP vous rembourse.',
  'notification.order_cancelled_buyer.title': 'Commande annulée',
  'notification.order_cancelled_buyer.body': 'L’acheteuse a annulé la commande #{number}.',
  'notification.order_cancelled_shop.title': 'Commande annulée par la boutique',
  'notification.order_cancelled_shop.body': 'Commande #{number} annulée : JP vous rembourse.',
  'notification.order_preparing.title': 'En préparation',
  'notification.order_preparing.body': 'La boutique prépare la commande #{number}.',
  'notification.order_shipped.title': 'Expédiée',
  'notification.order_shipped.body': 'La boutique dit avoir expédié la #{number}.',
  'notification.order_delivered.title': 'Livrée',
  'notification.order_delivered.body': 'La boutique dit avoir livré la #{number}.',
  'notification.order_confirmed.title': 'Reçue',
  'notification.order_confirmed.body': 'L’acheteuse a reçu la commande #{number}.',
  'notification.handover_message.title': 'Nouveau message',
  'notification.handover_message.body': 'Sur la remise de la #{number}.',
  'email.code.subject': '{code} est votre code JP',
  'email.code.body':
    'Votre code : {code}\nIl est valable {minutes} minutes. Si vous ne l’avez pas demandé, ignorez ce message.',
  'notification.handover_proposed.title': 'Remise proposée',
  'notification.handover_proposed.body': 'Un lieu et un moment pour la #{number}.',
  'notification.handover_agreed.title': 'Remise convenue',
  'notification.handover_agreed.body': 'Lieu et moment de la #{number} convenus.',
  'notification.dispute_opened.title': 'Problème signalé',
  'notification.dispute_opened.body': 'L’acheteuse signale un problème sur la #{number}.',
  'notification.dispute_message.title': 'Nouveau message',
  'notification.dispute_message.body': 'Sur le problème de la #{number}.',
  'notification.dispute_proposal.title': 'Solution proposée',
  'notification.dispute_proposal.body': 'La boutique propose une solution pour la #{number}.',
  'notification.dispute_resolved.title': 'Problème réglé',
  'notification.dispute_resolved.body': 'L’acheteuse dit que la #{number} est réglée.',
  'notification.review_received.title': 'Nouvel avis',
  'notification.review_received.body': 'La #{number} a reçu {note}/5.',
  'notification.follow_new.title': 'Nouveauté chez {shop}',
  'notification.referral_voucher.title': 'Un bon de {amount} Ar pour vous',
  'notification.referral_voucher.body':
    'Votre amie a reçu sa 1re commande. Il vaut sur la suivante ({days} jours).',
  'notification.referral_shop.title': 'Votre filleule a fait sa première vente',
  'notification.referral_shop.body': 'Commission JP divisée par deux sur vos ventes, {days} jours.',
  'notification.question_new.title': 'Nouvelle question : {article}',
  'notification.restock.title': 'De retour : {article}',
  'notification.restock.body': '{variant} est de retour. Premier arrivé, premier servi.',
  'notification.question_new.body': '{text}',
  'notification.question_reply.title': '{shop} a répondu à votre question',
  'notification.question_reply.body': '{text}',
  'notification.follow_new.body': '{article} — {price} Ar',
  'notification.follow_live.title': '{shop} est en direct',
  'notification.follow_live.body': '{title} — venez voir',
  'notification.follow_promo.title': 'Promotion chez {shop}',
  'notification.follow_promo.body': '{article} : −{percent} %, {price} Ar',
  'notification.shop_promo.title': '{shop} : {offer}',
  'notification.shop_promo.body': 'Jusqu’au {date}. Touchez pour voir.',
  'notification.follow_promos.title': '{count} boutiques suivies en promotion',
  'notification.follow_promos.body': 'Leurs offres sont sur leur vitrine.',
  'promotion.offer.percentage': '−{value} %',
  'promotion.offer.amount': '−{value} Ar l’article',
  'promotion.offer.free_shipping': 'Livraison offerte',
  'notification.tier_up.title': 'Cliente {tier} chez {shop} !',
  'notification.tier_up.body': 'Merci pour vos commandes.',
  'notification.tier_ending.title': 'Votre palier {tier} chez {shop} se termine',
  'notification.tier_ending.body': 'Une commande avant le {date} le garde.',
  'notification.payout_sent.title': 'Versement envoyé',
  'notification.payout_sent.body': 'JP vous a versé {amount} Ar (réf. {reference}).',
  'notification.refund_sent.title': 'Remboursement envoyé',
  'notification.refund_sent.body': 'JP vous a remboursé {amount} Ar (réf. {reference}).',
  'catalogue.provisional_name': 'Article du {date}',
};

/**
 * Le malgache — la language parlée, celle que les écrans proposent en premier.
 *
 * Traductions à FAIRE RELIRE par un locuteur avant mise en production : elles
 * sont proposées ici pour que le type tienne et que les écrans aient de quoi
 * s'afficher, pas certifiées.
 */
const MG: Messages = {
  // ── Transverse ────────────────────────────────────────────────────────────
  'error.invalid_request': 'Misy tsy feno na diso ny fampahalalana.',
  'error.unauthenticated': 'Midira aloha vao manohy.',
  'error.unauthorized': 'Tsy manana alalana amin’ity ianao.',
  'error.not_found': 'Tsy misy intsony ity.',
  'error.conflict': 'Nisy nanova ity raha mbola niasa ianao.',
  'error.rate_limited': 'Be loatra ny andrana. Andramo indray afaka {duration}.',
  'error.offline': 'Tsy misy fifandraisana. Voatahiry ny fanovanao.',
  'error.unavailable': 'Tsy mandeha vetivety ny serivisy. Andramo indray.',

  // ── Idempotence (RB10) ────────────────────────────────────────────────────
  'error.idempotency_key_missing': 'Mila fanalahidy idempotence ity fangatahana ity.',
  'error.idempotency_key_reused': 'Efa nampiasaina io fanalahidy io taloha.',

  // ── Code à usage unique (R-C5 à R-C10) ───────────────────────────────────
  'otp.sent': 'Kaody miisa 6 nalefa tany amin’ny {email}.',
  'otp.expired': 'Lany daty ity kaody ity. Mangataha vaovao.',
  'otp.invalid': 'Diso ity kaody ity. {remaining} andrana sisa.',
  'otp.exhausted': 'Be loatra ny diso. Mangataha kaody vaovao.',

  // ── États d'écran (les quatre, imposés par le design system) ──────────────
  'state.loading': 'Eo am-pakana…',
  'state.empty': 'Mbola tsy misy na inona na inona.',
  'state.error': 'Tsy tafiditra. Tsindrio hanandrana.',
  'state.offline': 'Tsy misy fifandraisana — ity ny voatahiry.',

  // ── Erreurs spécifiques à l'identité (Ajouté pour F0.1) ───────────────────
  'error.otp_invalid': 'Diso ny kaody. Andramo indray. {remaining} sisa.',
  'error.otp_expired': 'Lany daty ity kaody ity. Mangataha vaovao.',
  'error.otp_attempts_exhausted': 'Be loatra ny diso. Mangataha kaody vaovao.',
  'error.otp_rate_limited': 'Be loatra ny fangatahana. Andramo afaka {duration}.',
  'error.email_already_used': 'Efa ampiasaina io adiresy mailaka io.',
  'recovery.rejected': 'Tsy mifanaraka tsara amin’ny tantaran’ity kaonty ity ny zavatra nomenao.',
  'error.invalid_credentials': 'Diso ny mailaka na ny tenimiafina.',
  'error.phone_absent': 'Ampidiro aloha ny laharanao.',
  'error.sms_unavailable': 'Tsy lasa ny SMS. Afaka manohy ianao.',
  'sms.phone_code': 'JP : {code} no kaodinao. Lany afaka {minutes} min.',
  'error.email_change_absent': 'Tsy manan-kery intsony ity fangatahana ity. Avereno.',
  'notification.email_change.title': 'Niova ny adiresin’ny kaonty JP-nao',
  'notification.email_change.body':
    '{email} no ampiasain’ny kaontinao izao. Tsy ianao ? Avereno ao anatin’ny 7 andro amin’ny rohy eto ambany.',
  'error.email_unavailable': 'Tsy azo ampiasaina io adiresy io. Misafidiana hafa.',
  'error.contest_invalid': 'Tsy manan-kery intsony ity rohy ity. Averenoy ny kaontinao.',
  'error.invalid_external_token': 'Tsy mety ny jeton ivelany.',
  'error.email_unverified': 'Hamarino aloha ny mailakao vao manohy.',
  'error.token_replayed': 'Par sécurité, cette session a été fermée. Reconnectez-vous.',
  'error.reverification_required': 'Confirmez votre identité pour continuer.',

  // ── Vérification boutique (F0.6) — à faire relire ────────────────────────
  'verification.deja_validee': 'Efa voamarina ny fivarotanao. Afaka manomboka mivarotra ianao.',
  'verification.refus_definitif':
    'Ho an’ny efa lehibe ihany ny fivarotana amin’ny JP. Afaka mividy, manaraka ary maneho hevitra ianao.',
  'verification.msisdn_invalide':
    'Ampidiro laharana Mobile Money misy isa 10 manomboka amin’ny 0, ohatra 034 12 345 67.',
  'verification.prestataire_indisponible':
    'Tsy azo atao vetivety ny fanamarinana. Tsy misy very : andramo indray afaka minitra vitsy.',
  'verification.motif_obligatoire': 'Soraty ny antony tokony hijerenao ity taratasy ity.',

  // ── Kaonty : fampiatoana sy famafana (F0.11) — à faire relire ────────────
  'compte.confirmation_invalide': 'Soraty tsara ilay teny angatahina hanamafisana.',
  'compte.suppression_bloquee':
    'Tsy azo fafana aloha ny kaontinao. Jereo izay mbola tokony havaha.',
  'compte.suppression_absente': 'Tsy misy famafana hofoanana.',
  'compte.suspendu': 'Nampiatoin’ny JP ny kaontinao : tsy azonao ovaina irery.',
  'error.shop_absent': 'Sokafy aloha ny fivarotanao.',
  'error.buyer_account': 'Mividy amin’ny JP ity kaonty ity. Mila kaonty manokana ny fivarotana.',
  'error.universe_closed': 'Mbola tsy misokatra ity sehatra ity.',
  'error.photo_invalid': 'Tsy voavaky ny sary. Misafidiana hafa.',
  'error.photo_unavailable': 'Misy sary tsy tonga. Alefaso indray.',
  'error.variant_reserved':
    '{variant} : {reserved} voatokan’ny mpividy, tsy azo ahena intsony ny isa.',
  'error.stock_changed':
    'Niova ny tahiry teo anelanelany : {current} izao. Hamarino, dia tehirizo.',
  'stock.alert_low': '{article} : {available} sisa',
  'stock.alert_out': '{article} : lany',
  'stock.alert_body': 'Ampio na ahitsio ny isa ao amin’ny Tahiry.',
  'error.article_incomplete': 'Fenoy aloha ny antsipiriany vao asehoy.',
  'error.transition_forbidden': 'Tsy azo atao eto io toe-javatra io.',
  'error.promotion_running': 'Misy fihenam-bidy mandeha. Ajanony aloha vao ovay ny vidiny.',
  'error.follow_self': 'Tsy azonao arahina ny fivarotanao.',
  'error.referral_self': 'Anao io kaody io.',
  'error.referral_already': 'Efa manana mpanoro ianao.',
  'error.referral_too_late': 'Ho an’ny kaomandy na varotra voalohany ity.',
  'error.referral_no_shop': 'Kaody fivarotana : sokafy aloha ny anao.',
  'error.promotions_too_many': 'Promosiona folo farafahabetsany. Ajanony ny iray aloha.',
  'error.question_self': 'Tsy afaka manontany ny entanao ianao.',
  'error.restock_available': 'Misy io habe io : raiso izao.',
  'error.live_already_running': 'Misy mivantana hafa. Ajanony aloha.',
  'error.live_wrong_state': 'Tsy azo atao izany izao.',
  'error.live_closed': 'Tsy mandeha ity mivantana ity.',
  'error.stock_insufficient': 'Miala tsiny, {available} sisa.',
  'error.reservation_unavailable': 'Tsy azo tehirizina izao.',
  'error.order_nothing': 'Tsy misy voatahiry ho anao intsony amin’ity fivarotana ity.',
  'error.order_not_deliverable': 'Tsy mandefa amin’ity adiresy ity ity fivarotana ity.',
  'error.order_in_payment': 'Efa misy fandoavana mandeha ho an’ity fivarotana ity.',
  'error.order_transition': 'Kaomandy : tsy azo avadika ho {to} avy amin’ny {from}.',
  'error.order_changed': 'Niova ity kaomandy ity ; avereno jerena.',
  'error.order_already_shipped': 'Efa nalefa : mangataha famerenana.',
  'error.handover_closed': 'Mihidy ity resaka ity : vakiana fotsiny.',
  'error.handover_agreed': 'Efa nifanarahana ny toerana : tsy miova intsony.',
  'error.handover_own_proposal': 'Ny ankilany no manaiky.',
  'error.handover_changed': 'Niova ny tolo-kevitra : vakio indray.',
  'error.handover_time': 'Misafidiana fotoana ao anatin’ny 60 andro.',
  'error.dispute_not_possible': 'Tsy mbola nalefa : foano ny kaomandy.',
  'error.dispute_already_open': 'Efa misy fitarainana misokatra.',
  'error.dispute_closed': 'Vita ity fitarainana ity : vakiana fotsiny.',
  'error.dispute_proposal_shop': 'Ny fivarotana ihany no manolotra.',
  'error.dispute_resolve_buyer': 'Ny mpividy ihany no milaza fa vita.',
  'error.review_not_possible': 'Hamarino aloha fa voaray.',
  'error.review_already': 'Efa nanome naoty ianao.',
  'error.payment_provider_unavailable': 'Tsy azo andoavana aloha. Andramo indray afaka kelikely.',
  'error.order_not_payable': 'Tsy azo aloa intsony ity kaomandy ity.',
  'error.order_reservation_expired':
    'Lany ny fitahirizana. Avereno kaomandy avy ao amin’ny harona.',
  'error.payment_notification_refused': 'Notification nolavina.',
  'error.reservation_over': 'Tapitra ity fitehirizana ity.',
  'error.reservation_paying': 'Eo am-pandoavana : tsy foanana.',
  'error.payment_unavailable': 'Tsy mandray vola mbola ity.',
  'error.measurements_invalid': 'Hamarino ny refy.',
  'error.addresses_too_many': 'Adiresy {max} farafahabetsany : fafao ny iray aloha.',
  'preview.open': 'Sokafy ao amin’ny JP',
  'preview.shop_fallback': 'Fivarotana ao amin’ny JP',
  'preview.live_now': '{shop} : mivantana',
  'preview.live_now_desc': 'Mivantana ao amin’ny JP : jereo sy vidio.',
  'preview.live_soon': 'Mivantana ho avy ao amin’ny JP : sokafy ny app.',
  'preview.gone_title': 'Tsy misy intsony izany',
  'preview.gone_body': 'Jereo ny entana hafa ao amin’ny JP.',
  'preview.unknown_title': 'Tsy misy intsony ity rohy ity',
  'notification.reservation_expired.title': 'Lany fotoana',
  'notification.reservation_expired.body': 'Mety mbola misy {article}.',
  'notification.reservation_yours.title': 'Anao io',
  'notification.reservation_yours.body': 'Voatokana ho anao {article}. Aloavy.',
  'notification.order_paid.title': 'Voaray ny vola',
  'notification.order_paid.body': 'Voaloa ny kaomandy #{number}. Manomana azy {shop}.',
  'notification.order_received.title': 'Kaomandy vaovao voaloa',
  'notification.order_received.body': 'Voaloa ny kaomandy #{number} : omano.',
  'notification.order_refund_due.title': 'Nofoanana ny kaomandy',
  'notification.order_refund_due.body': 'Lany ny #{number} : averin’i JP ny volanao.',
  'notification.order_cancelled_buyer.title': 'Nofoanana ny kaomandy',
  'notification.order_cancelled_buyer.body': 'Nofoanan’ny mpividy ny kaomandy #{number}.',
  'notification.order_cancelled_shop.title': 'Nofoanan’ny fivarotana',
  'notification.order_cancelled_shop.body': 'Nofoanana ny #{number} : averin’i JP ny vola.',
  'notification.order_preparing.title': 'Am-panomanana',
  'notification.order_preparing.body': 'Manomana ny kaomandy #{number} ny fivarotana.',
  'notification.order_shipped.title': 'Nalefa',
  'notification.order_shipped.body': 'Nalefan’ny fivarotana ny #{number}.',
  'notification.order_delivered.title': 'Tonga',
  'notification.order_delivered.body': 'Tonga ny #{number}, hoy ny fivarotana.',
  'notification.order_confirmed.title': 'Voaray',
  'notification.order_confirmed.body': 'Voarain’ny mpividy ny #{number}.',
  'notification.handover_message.title': 'Hafatra vaovao',
  'notification.handover_message.body': 'Momba ny fanaterana ny #{number}.',
  'email.code.subject': '{code} no kaody JP anao',
  'email.code.body':
    'Ny kaodinao : {code}\nManan-kery mandritra ny {minutes} minitra izy. Raha tsy nangataka ianao dia aza raharahiana ity hafatra ity.',
  'notification.handover_proposed.title': 'Toerana natolotra',
  'notification.handover_proposed.body': 'Toerana sy fotoana ho an’ny #{number}.',
  'notification.handover_agreed.title': 'Nifanarahana',
  'notification.handover_agreed.body': 'Nifanarahana ny toerana ny #{number}.',
  'notification.dispute_opened.title': 'Olana nambara',
  'notification.dispute_opened.body': 'Nisy olana nambaran’ny mpividy ny #{number}.',
  'notification.dispute_message.title': 'Hafatra vaovao',
  'notification.dispute_message.body': 'Momba ny olan’ny #{number}.',
  'notification.dispute_proposal.title': 'Vahaolana natolotra',
  'notification.dispute_proposal.body': 'Nanolotra vahaolana ho an’ny #{number} ny fivarotana.',
  'notification.dispute_resolved.title': 'Voavaha',
  'notification.dispute_resolved.body': 'Voavaha ny #{number}, hoy ny mpividy.',
  'notification.review_received.title': 'Hevitra vaovao',
  'notification.review_received.body': 'Nahazo {note}/5 ny #{number}.',
  'notification.follow_new.title': 'Vaovao ao amin’i {shop}',
  'notification.referral_voucher.title': 'Bon {amount} Ar ho anao',
  'notification.referral_voucher.body':
    'Tonga ny kaomandy voalohan’ny namanao. Amin’ny manaraka ({days} andro).',
  'notification.referral_shop.title': 'Nivarotra voalohany ny fivarotana nasainao',
  'notification.referral_shop.body': 'Antsasany ny komisiona JP amin’ny varotrao, {days} andro.',
  'notification.question_new.title': 'Fanontaniana vaovao : {article}',
  'notification.restock.title': 'Tafaverina : {article}',
  'notification.restock.body': 'Misy indray ny {variant}. Izay tonga voalohany no mahazo.',
  'notification.question_new.body': '{text}',
  'notification.question_reply.title': '{shop} namaly ny fanontanianao',
  'notification.question_reply.body': '{text}',
  'notification.follow_new.body': '{article} — {price} Ar',
  'notification.follow_live.title': '{shop} : mivantana',
  'notification.follow_live.body': '{title} — avia jereo',
  'notification.follow_promo.title': 'Fihenam-bidy : {shop}',
  'notification.follow_promo.body': '{article} : −{percent} %, {price} Ar',
  'notification.shop_promo.title': '{shop} : {offer}',
  'notification.shop_promo.body': 'Hatramin’ny {date}. Tsindrio hijery.',
  'notification.follow_promos.title': '{count} fivarotana arahinao misy fihenam-bidy',
  'notification.follow_promos.body': 'Jereo ny vitrin’izy ireo.',
  'promotion.offer.percentage': '−{value} %',
  'promotion.offer.amount': '−{value} Ar/entana',
  'promotion.offer.free_shipping': 'Fandefasana maimaim-poana',
  'notification.tier_up.title': 'Mpanjifa {tier} amin’i {shop} ianao',
  'notification.tier_up.body': 'Misaotra tamin’ny kaomandinao.',
  'notification.tier_ending.title': 'Hifarana ny sokajy {tier} ao amin’i {shop}',
  'notification.tier_ending.body': 'Kaomandy alohan’ny {date} no mitazona azy.',
  'notification.payout_sent.title': 'Vola nalefa',
  'notification.payout_sent.body': 'Nandefa {amount} Ar ho anao i JP (laharana {reference}).',
  'notification.refund_sent.title': 'Vola naverina',
  'notification.refund_sent.body': 'Naverin’i JP {amount} Ar (laharana {reference}).',
  'catalogue.provisional_name': 'Entana tamin’ny {date}',
};

export const CATALOGS: Record<Language, Messages> = { en: EN, fr: FR, mg: MG };

export type MessageKey = keyof typeof EN;

export const KEYS = Object.keys(EN) as readonly MessageKey[];

/**
 * Traduit une clé, en remplaçant les variables `{name}` par leur valeur.
 *
 * Ne renvoie JAMAIS `undefined` : une clé inconnue retombe sur le français,
 * puis sur la clé elle-même. Un écran doit afficher quelque chose de moche
 * plutôt que rien — mais le typage de `MessageKey` rend le cas presque
 * impossible à atteindre depuis notre propre code.
 */
export function translate(
  key: MessageKey,
  language: Language = DEFAULT_LANGUAGE,
  variables: Readonly<Record<string, string | number>> = {},
): string {
  const template = CATALOGS[language][key] ?? CATALOGS[DEFAULT_LANGUAGE][key] ?? key;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in variables ? String(variables[name]) : whole,
  );
}

/** Les variables `{name}` attendues par un message donné. */
export function variablesOf(key: MessageKey): readonly string[] {
  return [...CATALOGS.en[key].matchAll(/\{(\w+)\}/g)].map((m) => m[1] as string);
}
