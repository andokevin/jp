/**
 * F0.15 — la microcopie du changement d'adresse. Source :
 * `docs/design/F0.15-changement-email.md` §5. Les messages d'ERREUR viennent
 * du serveur (`error.email_*`), déjà traduits.
 * Malagasy à faire relire : « Hamafiso », « Tsy ianao ve no nanova ? ».
 */
import type { ScreenLanguage } from './labels.js';

export interface EmailChangeLabels {
  readonly entry: string;
  readonly title: string;
  readonly stepVerify: string;
  readonly stepNew: string;
  readonly stepConfirm: string;
  /** « Étape {n} sur 3 : {name} » */
  readonly stepOf: string;
  readonly warning: string;
  readonly currentLabel: string;
  readonly willSend: string;
  readonly sendCode: string;
  /** « Code envoyé à {email} » */
  readonly sentTo: string;
  readonly codeLabel: string;
  readonly verify: string;
  readonly newLabel: string;
  readonly newExample: string;
  readonly getCode: string;
  readonly confirm: string;
  readonly sameAddress: string;
  readonly noAccess: string;
  readonly noCode: string;
  /** « Renvoyer dans {time} » */
  readonly resendIn: string;
  readonly edit: string;
  readonly doneTitle: string;
  /** « Votre adresse est maintenant {email}. … » */
  readonly done: string;
  readonly finish: string;
  readonly contestTitle: string;
  readonly contestIntro: string;
  readonly contestButton: string;
  /** « Votre adresse {email} est de nouveau celle du compte. … » */
  readonly contested: string;
  readonly signIn: string;
  readonly recover: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly waiting: string;
  readonly offline: string;
}

export const EMAIL_CHANGE_LABELS: Readonly<Record<ScreenLanguage, EmailChangeLabels>> = {
  fr: {
    entry: 'Changer mon email',
    title: 'Changer mon email',
    stepVerify: 'Vérifier',
    stepNew: 'Nouvelle adresse',
    stepConfirm: 'Confirmer',
    stepOf: 'Étape {n} sur 3 : {name}',
    warning:
      'Votre numéro Mobile Money reçoit vos ventes. Pour votre sécurité, nous vérifions les deux adresses, et le numéro ne pourra pas changer pendant 7 jours.',
    currentLabel: 'ADRESSE ACTUELLE',
    willSend: 'Nous allons envoyer un code à cette adresse.',
    sendCode: 'Envoyer le code',
    sentTo: 'Code envoyé à {email}',
    codeLabel: 'Code à 6 chiffres',
    verify: 'Vérifier',
    newLabel: 'NOUVELLE ADRESSE EMAIL',
    newExample: 'hanta.nouvelle@gmail.com',
    getCode: 'Recevoir le code',
    confirm: 'Confirmer',
    sameAddress: 'C’est déjà votre adresse.',
    noAccess: 'Je n’ai plus accès à cette adresse',
    noCode: 'Je n’ai pas reçu le code',
    resendIn: 'Renvoyer dans {time}',
    edit: 'Modifier',
    doneTitle: 'C’est fait',
    done: 'Votre adresse est maintenant {email}. Nous avons prévenu l’ancienne adresse.',
    finish: 'Terminé',
    contestTitle: 'Ce changement n’était pas vous ?',
    contestIntro:
      'Nous allons remettre votre ancienne adresse sur le compte et fermer toutes les sessions ouvertes.',
    contestButton: 'Remettre mon adresse',
    contested:
      'Votre adresse {email} est de nouveau celle du compte. Toutes les sessions ont été fermées. Connectez-vous avec un code.',
    signIn: 'Me connecter',
    recover: 'Récupérer mon compte',
    loading: 'Chargement…',
    loadFailed: 'La demande n’a pas pu être chargée.',
    retry: 'Réessayer',
    waiting: 'Un instant…',
    offline: 'Pas de connexion. Réessayez quand le réseau revient.',
  },
  mg: {
    entry: 'Hanova ny mailako',
    title: 'Hanova ny mailako',
    stepVerify: 'Hamarino',
    stepNew: 'Adiresy vaovao',
    stepConfirm: 'Hamafiso',
    stepOf: 'Dingana {n} amin’ny 3 : {name}',
    warning:
      'Ny laharana Mobile Money-nao no mandray ny varotrao. Ho fiarovana anao, hamarininay ireo adiresy roa, ary tsy azo ovaina mandritra ny 7 andro ny laharana.',
    currentLabel: 'ADIRESY AMPIASAINA',
    willSend: 'Handefa kaody amin’io adiresy io izahay.',
    sendCode: 'Alefaso ny kaody',
    sentTo: 'Kaody nalefa tany amin’ny {email}',
    codeLabel: 'Kaody misy isa 6',
    verify: 'Hamarino',
    newLabel: 'ADIRESY VAOVAO',
    newExample: 'hanta.vaovao@gmail.com',
    getCode: 'Handray ny kaody',
    confirm: 'Hamafiso',
    sameAddress: 'Io efa adiresinao io.',
    noAccess: 'Tsy afaka miditra amin’io adiresy io intsony aho',
    noCode: 'Tsy tonga ny kaody',
    resendIn: 'Alefa indray afaka {time}',
    edit: 'Ovay',
    doneTitle: 'Vita',
    done: '{email} no adiresinao izao. Nampahafantarinay ny adiresy taloha.',
    finish: 'Vita',
    contestTitle: 'Tsy ianao ve no nanova ?',
    contestIntro:
      'Haverinay amin’ny kaonty ny adiresinao taloha ary hakatonay ny fidirana rehetra misokatra.',
    contestButton: 'Avereno ny adiresiko',
    contested:
      'Ny adiresinao {email} indray no an’ny kaonty. Nakatona ny fidirana rehetra. Midira amin’ny kaody.',
    signIn: 'Hiditra',
    recover: 'Haverina ny kaontiko',
    loading: 'Andraso kely…',
    loadFailed: 'Tsy voaray ny fangatahana.',
    retry: 'Andramo indray',
    waiting: 'Andraso kely…',
    offline: 'Tsy misy fifandraisana. Andramo indray rehefa miverina ny tambajotra.',
  },
};
