/**
 * F0.3 — la microcopie de la récupération. Source : `docs/design/F0.3-recuperation.md` §5.
 * Malagasy à faire relire : « fitoriana », « antontan-taratasy », « tombanana ».
 */
import type { ScreenLanguage } from './labels.js';

export interface RecoveryLabels {
  readonly entry: string;
  readonly follow: string;
  readonly title: string;
  readonly intro: string;
  readonly oldEmail: string;
  readonly newEmail: string;
  readonly newEmailHelp: string;
  readonly firstName: string;
  readonly lastOrder: string;
  readonly lastOrderHelp: string;
  readonly amount: string;
  readonly amountHelp: string;
  readonly phone: string;
  readonly optional: string;
  readonly freeze: string;
  readonly send: string;
  readonly received: string;
  readonly file: string;
  readonly answerFrom: string;
  readonly pending: string;
  readonly refresh: string;
  readonly accepted: string;
  readonly getCode: string;
  readonly noAppeal: string;
  readonly createAccount: string;
  readonly expired: string;
  readonly confirmed: string;
  readonly resendCode: string;
}

export const RECOVERY_LABELS: Readonly<Record<ScreenLanguage, RecoveryLabels>> = {
  fr: {
    entry: 'Je n’ai plus accès à cette adresse',
    follow: 'Suivre ma demande',
    title: 'Récupérer mon compte',
    intro: 'Nous allons vérifier que ce compte est bien le vôtre. Réponse à partir d’une heure.',
    oldEmail: 'ANCIENNE ADRESSE EMAIL',
    newEmail: 'NOUVELLE ADRESSE EMAIL',
    newEmailHelp: 'Nous y enverrons un code',
    firstName: 'VOTRE PRÉNOM',
    lastOrder: 'VOTRE DERNIÈRE COMMANDE',
    lastOrderHelp: 'Le nom d’un article suffit — par exemple : robe wax bleue',
    amount: 'MONTANT APPROXIMATIF',
    amountHelp: 'Une estimation suffit',
    phone: 'TÉLÉPHONE DE LIVRAISON',
    optional: 'facultatif',
    freeze: 'Le numéro mobile money de votre boutique ne peut pas changer pendant la vérification.',
    send: 'Envoyer ma demande',
    received: 'Demande reçue',
    file: 'Dossier {numero}',
    answerFrom: 'Réponse à partir de {time}',
    pending: 'Nous vérifions votre demande.',
    refresh: 'Actualiser',
    accepted: 'C’est bien votre compte. Recevez un code sur {email} pour terminer.',
    getCode: 'Recevoir le code',
    noAppeal: 'Il n’y a pas de recours. Vous pouvez créer un nouveau compte.',
    createAccount: 'Créer un compte',
    expired: 'Cette demande a expiré sans être confirmée. Vous pouvez en faire une nouvelle.',
    confirmed: 'Votre compte utilise maintenant votre nouvelle adresse.',
    resendCode: 'Renvoyer le code',
  },
  mg: {
    entry: 'Tsy afaka miditra amin’io adiresy io intsony aho',
    follow: 'Hanaraka ny fangatahako',
    title: 'Haverina ny kaontiko',
    intro: 'Hojerenay fa anao tokoa io kaonty io. Valiny afaka adiny iray.',
    oldEmail: 'ADIRESY TALOHA',
    newEmail: 'ADIRESY VAOVAO',
    newEmailHelp: 'Handefasanay kaody',
    firstName: 'NY ANARANAO',
    lastOrder: 'NY KAOMANDY FARANY',
    lastOrderHelp: 'Ampy ny anaran’ny entana iray — ohatra : akanjo wax manga',
    amount: 'VIDINY TOMBANANA',
    amountHelp: 'Ampy ny tombana',
    phone: 'FINDAIN’NY FANATERANA',
    optional: 'tsy voatery',
    freeze: 'Tsy azo ovaina ny laharana mobile money an’ny fivarotanao mandritra ny fanamarinana.',
    send: 'Alefaso ny fangatahako',
    received: 'Voaray ny fangatahana',
    file: 'Antontan-taratasy {numero}',
    answerFrom: 'Valiny manomboka amin’ny {time}',
    pending: 'Eo am-panamarinana ny fangatahanao izahay.',
    refresh: 'Havaozina',
    accepted: 'Anao tokoa ity kaonty ity. Mahazoa kaody ao amin’ny {email} hamaranana.',
    getCode: 'Handray ny kaody',
    noAppeal: 'Tsy misy fitoriana. Afaka manokatra kaonty vaovao ianao.',
    createAccount: 'Hanokatra kaonty',
    expired: 'Lany daty ity fangatahana ity. Afaka manao vaovao ianao.',
    confirmed: 'Ny adiresy vaovao no ampiasain’ny kaontinao izao.',
    resendCode: 'Alefaso indray ny kaody',
  },
};
