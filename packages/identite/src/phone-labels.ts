/**
 * F0.16 — la microcopie du téléphone. Source : `docs/design/F0.16-telephone.md` §3.
 */
import type { ScreenLanguage } from './labels.js';

export interface PhoneLabels {
  readonly entry: string;
  readonly title: string;
  readonly intro: string;
  readonly label: string;
  /** Le libellé lu par le lecteur d'écran : en casse normale. */
  readonly labelA11y: string;
  readonly example: string;
  readonly verify: string;
  /** « Code envoyé par SMS au {phone} » */
  readonly sentTo: string;
  readonly codeLabel: string;
  readonly confirm: string;
  readonly resend: string;
  readonly skip: string;
  readonly verified: string;
  readonly unverified: string;
  readonly invalid: string;
  readonly smsUnavailable: string;
  readonly offline: string;
  readonly waiting: string;
}

export const PHONE_LABELS: Readonly<Record<ScreenLanguage, PhoneLabels>> = {
  fr: {
    entry: 'Mon téléphone',
    title: 'Mon téléphone',
    intro:
      'La boutique vous appelle à ce numéro pour la remise de vos commandes. Il n’est jamais demandé à l’inscription.',
    label: 'NUMÉRO DU DESTINATAIRE',
    labelA11y: 'Numéro du destinataire',
    example: '034 12 345 67',
    verify: 'Vérifier',
    sentTo: 'Code envoyé par SMS au {phone}',
    codeLabel: 'Code à 6 chiffres',
    confirm: 'Confirmer le code',
    resend: 'Renvoyer le code',
    skip: 'Continuer sans vérifier',
    verified: 'Numéro vérifié',
    unverified: 'Numéro non vérifié — la boutique le saura.',
    invalid: 'Un numéro mobile malgache : 03X XX XXX XX',
    smsUnavailable: 'Le SMS ne peut pas partir pour le moment. Vous pouvez continuer.',
    offline: 'Pas de connexion. Réessayez quand le réseau revient.',
    waiting: 'Un instant…',
  },
  mg: {
    entry: 'Ny findaiko',
    title: 'Ny findaiko',
    intro:
      'Io laharana io no iantsoan’ny fivarotana anao amin’ny fanaterana. Tsy angatahina mihitsy rehefa misoratra anarana.',
    label: 'LAHARANA HANDRAY',
    labelA11y: 'Laharana handray',
    example: '034 12 345 67',
    verify: 'Hamarino',
    sentTo: 'Kaody nalefa tamin’ny SMS tany amin’ny {phone}',
    codeLabel: 'Kaody misy isa 6',
    confirm: 'Hamafiso ny kaody',
    resend: 'Alefaso indray ny kaody',
    skip: 'Tohizo tsy misy fanamarinana',
    verified: 'Voamarina ny laharana',
    unverified: 'Tsy voamarina ny laharana — ho fantatry ny fivarotana.',
    invalid: 'Laharana finday malagasy : 03X XX XXX XX',
    smsUnavailable: 'Tsy afaka lasa aloha ny SMS. Afaka manohy ianao.',
    offline: 'Tsy misy fifandraisana. Andramo indray rehefa miverina ny tambajotra.',
    waiting: 'Andraso kely…',
  },
};
