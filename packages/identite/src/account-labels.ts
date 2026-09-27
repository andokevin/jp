/**
 * Les libellés « Mon compte » — F0.11, repris mot pour mot du design
 * *(docs/design/F0.11-suppression.md §7)*
 *
 * **MG et FR seulement**, comme `labels.ts`, `VERIFICATION_LABELS` et
 * `BADGE_LABELS` : ce sont les mots d'un écran, pas des messages du serveur.
 *
 * ⚠ **Le malgache est proposé, non certifié** : « tahiry » pour la cagnotte,
 * « Hamelona » pour réactiver et les neuf chaînes `reverify*` attendent une
 * relecture par un locuteur.
 *
 * **Les `reverify*` ne viennent pas du design F0.11.** L'écran de preuve
 * d'identité appartient à F0.2 *(RG-12)*, dont le frontend n'est pas encore
 * livré ; #28 le monte parce que la suppression en a besoin *(design §1)*. Ses
 * mots vivent ici en attendant, sous un préfixe à part pour être déplacés d'un
 * bloc le jour où F0.2 aura son propre fichier.
 *
 * Variables : `{montant}` (déjà formaté par `@jp/money`), `{nombre}`
 * (`integer()` de `@jp/i18n`), `{date}` (`date()`), `{jours}`, `{mot}`,
 * `{email}` — remplies par `fill` de `verification-labels.ts`.
 */
import type { ScreenLanguage } from './labels.js';

export interface AccountLabels {
  readonly accountTitle: string;
  readonly accountStatusLabel: string;
  readonly accountStatusActive: string;
  readonly accountStatusDeactivated: string;
  readonly accountStatusDeletionScheduled: string;
  readonly accountStatusSuspended: string;
  readonly accountStatusActiveHelp: string;
  readonly accountStatusDeactivatedHelp: string;
  readonly accountDeactivateRow: string;
  readonly accountDeactivateRowHelp: string;
  readonly accountDeleteRow: string;
  readonly accountDeleteRowHelp: string;
  readonly accountReactivateButton: string;
  readonly accountDeactivateTitle: string;
  readonly accountDeactivateIntro: string;
  readonly accountDeactivatePointHidden: string;
  readonly accountDeactivatePointKept: string;
  readonly accountDeactivatePointReturn: string;
  readonly accountDeactivateButton: string;
  readonly accountDeleteTitle: string;
  readonly accountDeleteIntro: string;
  readonly accountDeleteConsequencesTitle: string;
  readonly accountConsequenceCagnotte: string;
  readonly accountConsequenceOrdersOne: string;
  readonly accountConsequenceOrdersOther: string;
  readonly accountConsequenceReviews: string;
  readonly accountConsequenceShop: string;
  readonly accountConsequenceProfile: string;
  readonly accountDeleteBlockersTitle: string;
  readonly accountBlockerBuyerTitleOne: string;
  readonly accountBlockerBuyerTitleOther: string;
  readonly accountBlockerBuyerBody: string;
  readonly accountBlockerBuyerActionOne: string;
  readonly accountBlockerBuyerActionOther: string;
  readonly accountBlockerSellerTitleOne: string;
  readonly accountBlockerSellerTitleOther: string;
  readonly accountBlockerSellerBody: string;
  readonly accountBlockerSellerAction: string;
  readonly accountDeleteBlockedFooter: string;
  readonly accountConfirmWord: string;
  readonly accountConfirmLabel: string;
  readonly accountConfirmHelp: string;
  readonly accountConfirmMismatch: string;
  readonly accountConfirmReadyA11y: string;
  readonly accountDeleteButton: string;
  readonly accountDeleteButtonHintDisabled: string;
  readonly accountDeleteAlternative: string;
  readonly accountScheduledTitle: string;
  readonly accountScheduledCountdownZero: string;
  readonly accountScheduledCountdownOne: string;
  readonly accountScheduledCountdownOther: string;
  readonly accountScheduledDate: string;
  readonly accountScheduledBody: string;
  readonly accountScheduledPostponed: string;
  readonly accountCancelButton: string;
  readonly accountCancelHelp: string;
  readonly accountCancelDone: string;
  readonly accountBannerDeactivated: string;
  readonly accountBannerReactivate: string;
  readonly accountBannerDeletion: string;
  readonly accountBannerCancel: string;
  readonly accountBannerSuspended: string;
  readonly accountReactivateDone: string;
  readonly accountErrorLoadTitle: string;
  readonly accountErrorOfflineAction: string;
  readonly accountErrorBlockedNow: string;
  readonly accountErrorReactivateSuspended: string;
  readonly accountErrorNothingToCancel: string;
  readonly accountErrorSendFailed: string;
  readonly accountErrorReverifyAbandoned: string;
  readonly reverifyTitle: string;
  readonly reverifyIntro: string;
  readonly reverifyPasswordLabel: string;
  readonly reverifyPasswordButton: string;
  readonly reverifyCodeLink: string;
  readonly reverifyCodeSent: string;
  readonly reverifyCodeLabel: string;
  readonly reverifyPasswordLink: string;
  readonly reverifyCancel: string;
}

const MG: AccountLabels = {
  accountTitle: 'Ny kaontiko',
  accountStatusLabel: 'TOETRAN’NY KAONTY',
  accountStatusActive: 'Miasa',
  accountStatusDeactivated: 'Miato',
  accountStatusDeletionScheduled: 'Famafana voalahatra',
  accountStatusSuspended: 'Nampiatoin’ny JP',
  accountStatusActiveHelp: 'Hita ny mombamomba anao sy ny fivarotanao.',
  accountStatusDeactivatedHelp: 'Tsy misy mahita ny mombamomba anao na ny fivarotanao.',
  accountDeactivateRow: 'Hampiato ny kaontiko',
  accountDeactivateRowHelp: 'Fiatoana — miverena rehefa tianao',
  accountDeleteRow: 'Hamafa ny kaontiko',
  accountDeleteRowHelp: 'Tsy azo averina afaka 30 andro',
  accountReactivateButton: 'Hamelona ny kaontiko',
  accountDeactivateTitle: 'Hampiato ny kaontiko',
  accountDeactivateIntro: 'Miato vetivety ny kaontinao. Tsy misy voafafa.',
  accountDeactivatePointHidden: 'Tsy hita intsony ny mombamomba anao sy ny fivarotanao.',
  accountDeactivatePointKept: 'Voatahiry avokoa ny baikonao, ny hevitrao ary ny tahirinao.',
  accountDeactivatePointReturn: 'Raha hiverina, midira indray ary tsindrio ny « Hamelona ».',
  accountDeactivateButton: 'Hampiato ny kaontiko',
  accountDeleteTitle: 'Hamafa ny kaontiko',
  accountDeleteIntro:
    'Hatsahatra avy hatrany ny kaontinao, ary hofafana afaka 30 andro. Mandritra izany dia azonao foanana.',
  accountDeleteConsequencesTitle: 'Izay ho very aminao',
  accountConsequenceCagnotte: 'Ho very ny tahirinao {montant}',
  accountConsequenceOrdersOne: 'Tsy ho azo jerena intsony ny baiko nataonao',
  accountConsequenceOrdersOther: 'Tsy ho azo jerena intsony ireo baiko {nombre} nataonao',
  accountConsequenceReviews: 'Hijanona ho hita ny hevitrao, fa tsy misy anaranao',
  accountConsequenceShop: 'Hanjavona ny fivarotanao',
  accountConsequenceProfile: 'Ho voafafa ny mombamomba anao, ny fanarahanao ary ny safidinao',
  accountDeleteBlockersTitle: 'Alohan’ny hamafana',
  accountBlockerBuyerTitleOne: 'Baiko 1 mbola mandeha',
  accountBlockerBuyerTitleOther: 'Baiko {nombre} mbola mandeha',
  accountBlockerBuyerBody: 'Azonao fafana ny kaontinao rehefa voaray sy voamarinao ny baiko.',
  accountBlockerBuyerActionOne: 'Hijery ny baikoko',
  accountBlockerBuyerActionOther: 'Hijery ny baikoko',
  accountBlockerSellerTitleOne: 'Baiko 1 tsy mbola vita ao amin’ny fivarotanao',
  accountBlockerSellerTitleOther: 'Baiko {nombre} tsy mbola vita ao amin’ny fivarotanao',
  accountBlockerSellerBody: 'Alefaso na foano ny baiko mbola mandeha.',
  accountBlockerSellerAction: 'Hanokatra ny studio',
  accountDeleteBlockedFooter: 'Ho azo atao ny famafana rehefa voavaha ireo.',
  accountConfirmWord: 'FAFAO',
  accountConfirmLabel: 'SORATY « {mot} » HANAMAFISANA',
  accountConfirmHelp: 'Na sora-baventy na sora-madinika, mitovy ihany.',
  accountConfirmMismatch: 'Tsy io ilay teny. Soraty « {mot} ».',
  accountConfirmReadyA11y: 'Marina ilay teny. Azo tsindriana ny bokotra Hamafa tanteraka.',
  accountDeleteButton: 'Hamafa tanteraka',
  accountDeleteButtonHintDisabled: 'Soraty aloha ilay teny angatahina ao amin’ny saha.',
  accountDeleteAlternative: 'Hampiato vetivety fotsiny',
  accountScheduledTitle: 'Famafana voalahatra',
  accountScheduledCountdownZero: 'Anio',
  accountScheduledCountdownOne: 'Afaka 1 andro',
  accountScheduledCountdownOther: 'Afaka {jours} andro',
  accountScheduledDate: 'Hofafana ny kaontinao amin’ny {date}.',
  accountScheduledBody:
    'Mandra-pahatongan’izay dia miato izy : tsy misy mahita ny mombamomba anao na ny fivarotanao.',
  accountScheduledPostponed:
    'Nahemotra ny famafana : mbola misy baiko mandeha. Hatao izy rehefa vita ny baiko.',
  accountCancelButton: 'Foanana ny famafana',
  accountCancelHelp: 'Hiasa indray avy hatrany ny kaontinao.',
  accountCancelDone: 'Nofoanana ny famafana. Miasa indray ny kaontinao.',
  accountBannerDeactivated: 'Miato ny kaontinao',
  accountBannerReactivate: 'Hamelona',
  accountBannerDeletion: 'Hofafana amin’ny {date}',
  accountBannerCancel: 'Foanana',
  accountBannerSuspended: 'Nampiatoin’ny JP ny kaontinao',
  accountReactivateDone: 'Miasa indray ny kaontinao.',
  accountErrorLoadTitle: 'Tsy afaka naseho ny kaontinao',
  accountErrorOfflineAction: 'Tsy misy fifandraisana. Mila tambajotra ity asa ity.',
  accountErrorBlockedNow: 'Nisy baiko vao nanomboka : tsy azo atao aloha ny famafana.',
  accountErrorReactivateSuspended: 'Nampiatoin’ny JP ny kaontinao : tsy azonao velomina irery izy.',
  accountErrorNothingToCancel: 'Efa nofoanana io famafana io.',
  accountErrorSendFailed: 'Tsy tafita ny fandefasana. Andramo indray.',
  accountErrorReverifyAbandoned: 'Tsy nisy voafafa : tsy voamarina ny maha-ianao anao.',
  // ── Preuve d’identité (F0.2, RG-12) — montée par #28 ──────────────────
  reverifyTitle: 'Hamafiso fa ianao io',
  reverifyIntro: 'Alohan’ny handaminana ny famafana, porofoy fa anao ity kaonty ity.',
  reverifyPasswordLabel: 'TENIMIAFINA',
  reverifyPasswordButton: 'Hamafisina',
  reverifyCodeLink: 'Handray kaody amin’ny mailaka',
  reverifyCodeSent: 'Nalefa any amin’ny {email} ny kaody misy isa enina.',
  reverifyCodeLabel: 'KAODY VOARAY TAMIN’NY MAILAKA',
  reverifyPasswordLink: 'Hampiasa ny tenimiafiko',
  reverifyCancel: 'Foanana',
};

const FR: AccountLabels = {
  accountTitle: 'Mon compte',
  accountStatusLabel: 'ÉTAT DU COMPTE',
  accountStatusActive: 'Actif',
  accountStatusDeactivated: 'Désactivé',
  accountStatusDeletionScheduled: 'Suppression prévue',
  accountStatusSuspended: 'Suspendu par JP',
  accountStatusActiveHelp: 'Votre profil et votre boutique sont visibles.',
  accountStatusDeactivatedHelp: 'Personne ne voit votre profil ni votre boutique.',
  accountDeactivateRow: 'Désactiver mon compte',
  accountDeactivateRowHelp: 'Une pause — revenez quand vous voulez',
  accountDeleteRow: 'Supprimer mon compte',
  accountDeleteRowHelp: 'Définitif après 30 jours',
  accountReactivateButton: 'Réactiver mon compte',
  accountDeactivateTitle: 'Désactiver mon compte',
  accountDeactivateIntro: 'Votre compte se met en pause. Rien n’est effacé.',
  accountDeactivatePointHidden: 'Votre profil et votre boutique n’apparaissent plus à personne.',
  accountDeactivatePointKept: 'Vos commandes, vos avis et votre cagnotte sont conservés.',
  accountDeactivatePointReturn: 'Pour revenir, reconnectez-vous et touchez « Réactiver ».',
  accountDeactivateButton: 'Désactiver mon compte',
  accountDeleteTitle: 'Supprimer mon compte',
  accountDeleteIntro:
    'Votre compte sera désactivé tout de suite, puis supprimé dans 30 jours. D’ici là, vous pouvez annuler.',
  accountDeleteConsequencesTitle: 'Ce que vous perdrez',
  accountConsequenceCagnotte: 'Votre cagnotte de {montant} sera perdue',
  accountConsequenceOrdersOne: 'Votre commande passée ne sera plus consultable',
  accountConsequenceOrdersOther: 'Vos {nombre} commandes passées ne seront plus consultables',
  accountConsequenceReviews: 'Vos avis resteront en ligne, sans votre nom',
  accountConsequenceShop: 'Votre boutique disparaîtra',
  accountConsequenceProfile: 'Votre profil, vos abonnements et vos préférences seront effacés',
  accountDeleteBlockersTitle: 'Avant de pouvoir supprimer',
  accountBlockerBuyerTitleOne: '1 commande en cours',
  accountBlockerBuyerTitleOther: '{nombre} commandes en cours',
  accountBlockerBuyerBody:
    'Vous pourrez supprimer votre compte une fois la commande reçue et confirmée.',
  accountBlockerBuyerActionOne: 'Voir ma commande',
  accountBlockerBuyerActionOther: 'Voir mes commandes',
  accountBlockerSellerTitleOne: '1 commande à traiter dans votre boutique',
  accountBlockerSellerTitleOther: '{nombre} commandes à traiter dans votre boutique',
  accountBlockerSellerBody: 'Expédiez ou annulez vos commandes en cours.',
  accountBlockerSellerAction: 'Ouvrir le studio',
  accountDeleteBlockedFooter: 'La suppression sera possible une fois ces points réglés.',
  accountConfirmWord: 'SUPPRIMER',
  accountConfirmLabel: 'TAPEZ « {mot} » POUR CONFIRMER',
  accountConfirmHelp: 'Majuscules ou minuscules, peu importe.',
  accountConfirmMismatch: 'Ce n’est pas le mot attendu. Tapez « {mot} ».',
  accountConfirmReadyA11y: 'Mot correct. Le bouton Supprimer définitivement est actif.',
  accountDeleteButton: 'Supprimer définitivement',
  accountDeleteButtonHintDisabled: 'Tapez d’abord le mot demandé dans le champ.',
  accountDeleteAlternative: 'Désactiver temporairement à la place',
  accountScheduledTitle: 'Suppression programmée',
  accountScheduledCountdownZero: 'Aujourd’hui',
  accountScheduledCountdownOne: 'Dans 1 jour',
  accountScheduledCountdownOther: 'Dans {jours} jours',
  accountScheduledDate: 'Votre compte sera supprimé le {date}.',
  accountScheduledBody:
    'D’ici là, il reste désactivé : personne ne voit votre profil ni votre boutique.',
  accountScheduledPostponed:
    'Suppression reportée : une commande est encore en cours. Elle aura lieu dès que la commande sera terminée.',
  accountCancelButton: 'Annuler la suppression',
  accountCancelHelp: 'Votre compte redeviendra actif tout de suite.',
  accountCancelDone: 'Suppression annulée. Votre compte est de nouveau actif.',
  accountBannerDeactivated: 'Votre compte est désactivé',
  accountBannerReactivate: 'Réactiver',
  accountBannerDeletion: 'Suppression prévue le {date}',
  accountBannerCancel: 'Annuler',
  accountBannerSuspended: 'Votre compte est suspendu par JP',
  accountReactivateDone: 'Votre compte est de nouveau actif.',
  accountErrorLoadTitle: 'Impossible d’afficher votre compte',
  accountErrorOfflineAction: 'Pas de connexion. Cette action demande du réseau.',
  accountErrorBlockedNow:
    'Une commande vient de commencer : la suppression n’est plus possible pour l’instant.',
  accountErrorReactivateSuspended:
    'Votre compte a été suspendu par JP : vous ne pouvez pas le réactiver vous-même.',
  accountErrorNothingToCancel: 'Cette suppression avait déjà été annulée.',
  accountErrorSendFailed: 'L’envoi n’a pas abouti. Réessayez.',
  accountErrorReverifyAbandoned: 'Rien n’a été supprimé : votre identité n’a pas été confirmée.',
  // ── Preuve d’identité (F0.2, RG-12) — montée par #28 ──────────────────
  reverifyTitle: 'Confirmez que c’est vous',
  reverifyIntro: 'Avant de programmer la suppression, prouvez que ce compte est le vôtre.',
  reverifyPasswordLabel: 'MOT DE PASSE',
  reverifyPasswordButton: 'Confirmer',
  reverifyCodeLink: 'Recevoir un code par email',
  reverifyCodeSent: 'Un code à six chiffres a été envoyé à {email}.',
  reverifyCodeLabel: 'CODE REÇU PAR EMAIL',
  reverifyPasswordLink: 'Utiliser mon mot de passe',
  reverifyCancel: 'Annuler',
};

export const ACCOUNT_LABELS: Readonly<Record<ScreenLanguage, AccountLabels>> = { mg: MG, fr: FR };
