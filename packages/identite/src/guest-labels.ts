/**
 * F0.10 — la microcopie de l'invité. Source : `docs/design/F0.10-invite.md` §4.
 * Malagasy à faire relire : « fividiananao », « fandefasana mivantana », « voatahiry ».
 */
import type { ScreenLanguage } from './labels.js';

export interface GuestLabels {
  readonly continueAsGuest: string;
  readonly back: string;
  readonly guestBanner: string;
  readonly createAccount: string;
  readonly guestHomeTitle: string;
  readonly guestHomeText: string;
  readonly takeHint: string;
}

export const GUEST_LABELS: Readonly<Record<ScreenLanguage, GuestLabels>> = {
  fr: {
    continueAsGuest: 'Continuer sans compte',
    back: 'Retour',
    guestBanner: 'Vos achats sont protégés par JP.',
    createAccount: 'Créer mon compte',
    guestHomeTitle: 'Bienvenue sur JP',
    guestHomeText: 'Bientôt ici : les vitrines et les directs. Choisissez déjà votre langue.',
    takeHint: 'Inscription rapide, votre article reste réservé.',
  },
  mg: {
    continueAsGuest: 'Hanohy tsy misy kaonty',
    back: 'Hiverina',
    guestBanner: "Voaaro amin'ny JP ny fividiananao.",
    createAccount: 'Hanokatra kaonty',
    guestHomeTitle: "Tongasoa eto amin'ny JP",
    guestHomeText:
      'Tsy ho ela dia ho hita eto ny fivarotana sy ny fandefasana mivantana. Afaka misafidy ny fiteninao ianao izao.',
    takeHint: 'Fisoratana anarana haingana, voatahiry ho anao ny entana.',
  },
};
