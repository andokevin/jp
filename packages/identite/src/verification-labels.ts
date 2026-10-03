/**
 * Les libellés de la vérification — repris des maquettes, mot pour mot
 *
 * **MG et FR seulement**, comme `labels.ts` et pour la même raison : ce sont
 * les mots d'un écran, pas des messages d'erreur du serveur. Leur inventer un
 * équivalent anglais pour satisfaire la contrainte de `@jp/i18n` produirait une
 * langue que personne ne lira ici.
 *
 * ⚠ **Le malgache est proposé, non certifié** — comme les vingt-deux chaînes
 * de F0.1, il attend une relecture par un locuteur. C'est écrit pour que
 * personne ne le prenne pour acquis en le recopiant ailleurs.
 *
 * **Les motifs de refus sont ici, pas dans `@jp/i18n`, et c'est un choix.**
 * L'API ne transmet qu'un CODE *(voir `verification.ts`)* : le texte est rendu
 * par le client, dans la langue de l'écran. Un message traduit par le serveur
 * arriverait dans la langue qu'il a devinée, et `R-V3` exige un motif lisible —
 * donc dans la bonne langue, sur l'écran où on le lit.
 */
import type { verification } from '@jp/contracts';

import type { ScreenLanguage } from './labels.js';

interface VerificationLabels {
  // ── Écran A — dépôt ──────────────────────────────────────────────────────
  readonly depositTitle: string;
  readonly depositSupport: string;
  readonly depositStep: string;
  readonly msisdnLabel: string;
  readonly msisdnExample: string;
  readonly msisdnHelp: string;
  readonly holderLabel: string;
  readonly holderExample: string;
  readonly holderHelp: string;
  readonly compareNotice: string;
  readonly depositButton: string;
  readonly waiting: string;

  // ── Écran B — passage de témoin ──────────────────────────────────────────
  readonly handoffTitle: string;
  readonly handoffStep1: string;
  readonly handoffStep2: string;
  readonly handoffStep3: string;
  readonly handoffLanguageNotice: string;
  readonly handoffButton: string;
  readonly handoffLater: string;

  // ── Écran C — statut ─────────────────────────────────────────────────────
  readonly statusTitle: string;
  readonly waitingTitle: string;
  readonly waitingShort: string;
  readonly waitingLong: string;
  readonly waitingFootShort: string;
  readonly waitingFootLong: string;
  readonly resumeTitle: string;
  readonly resumeBody: string;
  readonly resumeButton: string;
  readonly refusedTitle: string;
  readonly retryButton: string;
  readonly verifiedTitle: string;
  readonly verifiedBody: string;
  readonly verifiedBadge: string;
  readonly verifiedButton: string;

  // ── F0.7 — la feuille du badge, ouverte au toucher ───────────────────────
  // Elle dit EXACTEMENT ce qui a été vérifié, et rien du compte Mobile Money :
  // son titulaire est déclaré, pas vérifié (`DP-17`, spec F0.7 §1).
  readonly badgeSheetTitle: string;
  readonly badgeSheetBody: string;
  readonly badgeSheetButton: string;

  // ── Les états techniques ─────────────────────────────────────────────────
  readonly errorTitle: string;
  readonly errorBody: string;
  readonly errorButton: string;
  readonly offlineBanner: string;
  readonly offlineKept: string;
  readonly refreshButton: string;
  readonly offlineNeedsNetwork: string;

  // ── Écran D — bannières du studio ────────────────────────────────────────
  readonly bannerPendingTitle: string;
  readonly bannerPendingBody: string;
  readonly bannerPendingLink: string;
  readonly bannerRefusedTitle: string;
  readonly bannerRefusedBody: string;
  readonly bannerRefusedLink: string;

  // ── Web — page de retour ─────────────────────────────────────────────────
  readonly returnReceivedTitle: string;
  readonly returnReceivedBody: string;
  readonly returnOpenApp: string;
  readonly returnInterruptedTitle: string;
  readonly returnInterruptedBody: string;
  readonly returnResumeApp: string;
  readonly returnInvalidTitle: string;
  readonly returnInvalidBody: string;
  readonly returnClose: string;
}

const FR: VerificationLabels = {
  depositTitle: 'Vérifier ma boutique',
  depositSupport: 'Une seule étape chez nous, le reste se fait avec notre partenaire.',
  depositStep: 'Étape 1 / 2',
  msisdnLabel: 'NUMÉRO MOBILE MONEY',
  msisdnExample: '034 12 345 67',
  msisdnHelp: 'Le numéro qui recevra vos ventes',
  holderLabel: 'NOM DU TITULAIRE DU COMPTE',
  holderExample: 'Rasoa Voahangy',
  holderHelp: 'Exactement le nom qui figure sur votre pièce d’identité',
  compareNotice: 'Ce nom sera comparé à votre pièce. S’ils diffèrent, la vérification est refusée.',
  depositButton: 'Continuer',
  waiting: 'Vérification...',

  handoffTitle: 'Munissez-vous de votre CIN',
  handoffStep1: 'Photographiez votre pièce, recto et verso',
  handoffStep2: 'Photographiez votre visage',
  handoffStep3: 'Vous revenez ici automatiquement',
  handoffLanguageNotice:
    'Cette étape se déroule en français chez notre partenaire de vérification.',
  handoffButton: 'Commencer la vérification',
  handoffLater: 'Plus tard',

  statusTitle: 'Ma vérification',
  waitingTitle: 'Vérification en cours',
  waitingShort: 'Réponse en général en moins de deux minutes.',
  waitingLong:
    'Votre dossier demande un contrôle supplémentaire. Nous revenons vers vous dès qu’il est terminé.',
  waitingFootShort: 'Mise à jour automatique',
  waitingFootLong: 'Contrôle approfondi',
  resumeTitle: 'Vérification interrompue',
  resumeBody: 'Vous avez fermé la fenêtre avant la fin. Rien n’est perdu.',
  resumeButton: 'Reprendre',
  refusedTitle: 'Vérification refusée',
  retryButton: 'Recommencer',
  verifiedTitle: 'Boutique vérifiée',
  verifiedBody: 'Vous pouvez mettre vos articles en vente.',
  verifiedBadge: 'Boutique vérifiée',
  verifiedButton: 'Mettre un article en vente',

  badgeSheetTitle: 'Boutique vérifiée',
  badgeSheetBody:
    'L’identité de la personne derrière cette boutique a été vérifiée par JP : pièce d’identité et photo du visage.',
  badgeSheetButton: 'J’ai compris',

  errorTitle: 'Impossible d’afficher votre vérification',
  errorBody: 'Réessayez dans un instant.',
  errorButton: 'Réessayer',
  offlineBanner: 'Pas de connexion — dernier état connu',
  offlineKept: 'Dernier état connu',
  refreshButton: 'Actualiser',
  offlineNeedsNetwork: 'Pas de connexion. La vérification demande du réseau.',

  bannerPendingTitle: 'Vérification en cours',
  bannerPendingBody: 'Vous pouvez préparer votre catalogue, pas encore vendre.',
  bannerPendingLink: 'Voir',
  bannerRefusedTitle: 'Vérification refusée',
  bannerRefusedBody: 'Votre pièce n’a pas pu être lue.',
  bannerRefusedLink: 'Corriger',

  returnReceivedTitle: 'Merci, nous avons reçu votre vérification',
  returnReceivedBody: 'Le résultat s’affiche dans l’application JP, sur votre téléphone.',
  returnOpenApp: 'Ouvrir l’application JP',
  returnInterruptedTitle: 'Vérification interrompue',
  returnInterruptedBody:
    'Vous n’avez pas terminé toutes les étapes chez le partenaire. Rien n’a été validé.',
  returnResumeApp: 'Reprendre dans l’application',
  returnInvalidTitle: 'Ce lien n’est plus valide',
  returnInvalidBody: 'Rouvrez la vérification depuis l’application JP.',
  returnClose: 'Vous pouvez fermer cette page.',
};

/** ⚠ Proposé, en attente de relecture par un locuteur — comme F0.1. */
const MG: VerificationLabels = {
  depositTitle: 'Hamarino ny fivarotako',
  depositSupport: 'Dingana tokana eto, ny ambiny kosa miaraka amin’ny mpiara-miombon’antoka.',
  depositStep: 'Dingana 1 / 2',
  msisdnLabel: 'LAHARANA MOBILE MONEY',
  msisdnExample: '034 12 345 67',
  msisdnHelp: 'Ny laharana handraisana ny vola',
  holderLabel: 'ANARAN’NY TOMPON’NY KAONTY',
  holderExample: 'Rasoa Voahangy',
  holderHelp: 'Araka ny anarana eo amin’ny karapanondronao',
  compareNotice:
    'Hampitahaina amin’ny karapanondronao io anarana io. Raha tsy mitovy dia ho lavina ny fanamarinana.',
  depositButton: 'Hanohy',
  waiting: 'Andalam-panamarinana...',

  handoffTitle: 'Aoka ho eny an-tananao ny karapanondro',
  handoffStep1: 'Alaivo sary ny karapanondronao, anoloana sy aoriana',
  handoffStep2: 'Alaivo sary ny tavanao',
  handoffStep3: 'Hiverina ho azy eto ianao aorian’izay',
  handoffLanguageNotice:
    'Amin’ny teny frantsay no hanaovana io dingana io any amin’ny mpiara-miombon’antoka.',
  handoffButton: 'Hanomboka ny fanamarinana',
  handoffLater: 'Manaraka indray',

  statusTitle: 'Ny fanamarinako',
  waitingTitle: 'Andalam-panamarinana',
  waitingShort: 'Matetika dia valiny ao anatin’ny roa minitra.',
  waitingLong:
    'Mila fanamarinana fanampiny ny antontan-taratasinao. Hiverina aminao izahay raha vantany vao vita.',
  waitingFootShort: 'Manavao ho azy',
  waitingFootLong: 'Fanamarinana mandalina',
  resumeTitle: 'Natsahatra ny fanamarinana',
  resumeBody: 'Nakatonao talohan’ny farany ny pejy. Tsy misy very ny nataonao.',
  resumeButton: 'Hanohy indray',
  refusedTitle: 'Nolavina ny fanamarinana',
  retryButton: 'Hamerina',
  verifiedTitle: 'Voamarina ny fivarotana',
  verifiedBody: 'Afaka mampiditra entana hamidy amin’izay ianao.',
  // F0.7 — tranché le 03/10/2026 : le libellé de `R-Z2`. Il dit « vendeur
  // digne de confiance » là où le français dit « boutique vérifiée » ; c'est
  // assumé, et la feuille ci-dessous dit précisément ce qui a été vérifié.
  verifiedBadge: 'Mpivarotra azo antoka',
  verifiedButton: 'Hivarotra entana',

  badgeSheetTitle: 'Mpivarotra azo antoka',
  // ⚠ Brouillon — à relire par un locuteur avant l'étape frontend.
  badgeSheetBody:
    'Nohamarinin’i JP ny maha-izy azy ny olona ao ambadiky ity fivarotana ity: karapanondro sy sarin’ny tarehy.',
  badgeSheetButton: 'Azoko',

  errorTitle: 'Tsy afaka naseho ny fanamarinanao',
  errorBody: 'Andramo indray afaka fotoana fohy.',
  errorButton: 'Andramo indray',
  offlineBanner: 'Tsy misy fifandraisana — toetra farany fantatra',
  offlineKept: 'Toetra farany fantatra',
  refreshButton: 'Havaozina',
  offlineNeedsNetwork: 'Tsy misy fifandraisana. Mila tambajotra ny fanamarinana.',

  bannerPendingTitle: 'Andalam-panamarinana',
  bannerPendingBody: 'Afaka manomana ny entanao ianao, fa mbola tsy afaka mivarotra.',
  bannerPendingLink: 'Hizaha',
  bannerRefusedTitle: 'Nolavina ny fanamarinana',
  bannerRefusedBody: 'Tsy voavaky ny karapanondronao.',
  bannerRefusedLink: 'Hanitsy',

  returnReceivedTitle: 'Misaotra, voaray ny fanamarinanao',
  returnReceivedBody: 'Hiseho ao amin’ny fampiharana JP amin’ny findainao ny valiny.',
  returnOpenApp: 'Hanokatra ny fampiharana JP',
  returnInterruptedTitle: 'Natsahatra ny fanamarinana',
  returnInterruptedBody:
    'Tsy vitanao ny dingana rehetra tany amin’ny mpiara-miombon’antoka. Tsy misy nankatoavina.',
  returnResumeApp: 'Hanohy ao amin’ny fampiharana',
  returnInvalidTitle: 'Tsy manan-kery intsony ity rohy ity',
  returnInvalidBody: 'Sokafy indray avy ao amin’ny fampiharana JP ny fanamarinana.',
  returnClose: 'Afaka akatonao ity pejy ity.',
};

export const VERIFICATION_LABELS: Readonly<Record<ScreenLanguage, VerificationLabels>> = {
  mg: MG,
  fr: FR,
};

/**
 * Les motifs de refus — **la partie la plus importante de ce fichier**.
 *
 * Sans lecteur humain et sans recours *(`DP-05`, `DP-18`)*, le motif est la
 * SEULE voie de correction : chacun nomme le point en défaut **et** l'action à
 * faire. Aucun ne dit « document non conforme », aucun ne dit « erreur
 * technique », aucun ne renvoie vers un support sans dire quoi lui dire.
 *
 * Et aucun ne nomme le prestataire : du point de vue de la vendeuse, c'est JP
 * qui vérifie. En changer un jour ne doit pas obliger à réécrire neuf messages.
 */
const REFUS_FR: Readonly<Record<verification.RefusalReason, string>> = {
  PIECE_ILLISIBLE:
    'La photo de votre pièce n’est pas exploitable. Reprenez-la à plat, sans reflet, avec les quatre coins visibles.',
  PIECE_EXPIREE: 'Votre pièce n’est plus valide. Déposez une pièce en cours de validité.',
  PIECE_NON_AUTHENTIQUE:
    'Les contrôles de sécurité de votre pièce n’ont pas abouti. Déposez l’original, pas une photocopie ni une photo d’écran.',
  VISAGE_NON_CONFORME:
    'Nous n’avons pas pu valider la photo de votre visage. Placez-vous face à une lumière douce, sans lunettes ni casquette, et recommencez.',
  VISAGE_DIFFERENT:
    'Le visage photographié ne correspond pas à celui de votre pièce. La vérification doit être faite par la personne titulaire de la pièce.',
  NOM_MOBILE_MONEY_DIFFERENT:
    'Le nom du compte Mobile Money que vous avez indiqué ({nom}) ne correspond pas au nom de votre pièce. Corrigez-le, ou utilisez un compte à votre nom.',
  PIECE_DEJA_UTILISEE:
    'Cette pièce d’identité a déjà servi à vérifier un compte. Connectez-vous à ce compte pour vendre.',
  MINEUR:
    'La vente sur JP est réservée aux personnes majeures. Vous pouvez continuer à acheter, suivre des boutiques et commenter.',
  CONTROLE_COMPLEMENTAIRE:
    'Nous n’avons pas pu valider votre boutique automatiquement. Ouvrez une demande d’assistance depuis « J’ai perdu l’accès à mon compte », en indiquant le numéro de dossier {numero}.',
};

/** ⚠ Proposé, en attente de relecture par un locuteur. */
const REFUS_MG: Readonly<Record<verification.RefusalReason, string>> = {
  PIECE_ILLISIBLE:
    'Tsy azo ampiasaina ny sarin’ny karapanondronao. Alaivo indray, mandry tsara, tsy misy taratra, hita avokoa ny zorony efatra.',
  PIECE_EXPIREE: 'Tsy manan-kery intsony ny karapanondronao. Ampidiro ny iray mbola manan-kery.',
  PIECE_NON_AUTHENTIQUE:
    'Tsy lasa ny fanamarinana ny fiarovana amin’ny karapanondronao. Ny tena izy no alefaso, fa tsy dika mitovy na sarin’ny efijery.',
  VISAGE_NON_CONFORME:
    'Tsy voamarina ny sarin’ny tavanao. Mitodiha amin’ny fahazavana malefaka, tsy misy solomaso na satroka, dia andramo indray.',
  VISAGE_DIFFERENT:
    'Tsy mifanaraka amin’ny sary eo amin’ny karapanondro ny tava nalaina. Ny tompon’ny karapanondro ihany no tokony hanao ny fanamarinana.',
  NOM_MOBILE_MONEY_DIFFERENT:
    'Tsy mifanaraka amin’ny anarana eo amin’ny karapanondronao ny anaran’ny kaonty Mobile Money nomenao ({nom}). Ahitsio, na ampiasao kaonty amin’ny anaranao.',
  PIECE_DEJA_UTILISEE:
    'Efa nampiasaina hanamarinana kaonty hafa io karapanondro io. Midira amin’io kaonty io raha te hivarotra ianao.',
  MINEUR:
    'Ny olon-dehibe ihany no afaka mivarotra ao amin’ny JP. Afaka mividy, manaraka fivarotana ary maneho hevitra foana ianao.',
  CONTROLE_COMPLEMENTAIRE:
    'Tsy voamarina ho azy ny fivarotanao. Manokafa fangatahana fanampiana avy ao amin’ny « Very ny fidirana amin’ny kaontiko », ary lazao ny laharana {numero}.',
};

export const REFUSAL_MESSAGES: Readonly<
  Record<ScreenLanguage, Readonly<Record<verification.RefusalReason, string>>>
> = { mg: REFUS_MG, fr: REFUS_FR };

/**
 * Remplit `{nom}` et `{numero}`. Même convention que `withTime` et que
 * `translate` de `@jp/i18n` — un seul motif de gabarit dans tout le dépôt.
 *
 * **Une valeur absente laisse le gabarit intact plutôt que d'écrire
 * `undefined`** : un motif de refus à trou reste lisible, `{nom}` compris ; un
 * motif qui affiche « undefined » ne l'est plus.
 */
export function fill(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (entier, cle: string) => values[cle] ?? entier);
}

/**
 * Le motif, prêt à afficher.
 *
 * `null` quand il n'y a pas de refus — l'appelant n'a pas à connaître la table.
 */
export function refusalMessage(
  language: ScreenLanguage,
  motif: verification.RefusalReason | null,
  values: Readonly<Record<string, string>> = {},
): string | null {
  if (motif === null) return null;
  return fill(REFUSAL_MESSAGES[language][motif], values);
}
