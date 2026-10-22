/**
 * F13.7 — les libellés autour des conditions. Les textes eux-mêmes viennent
 * du contrat (`legal`), en français pour l'instant : le malgache est à
 * traduire et à faire relire avec eux (A-03).
 */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesJuridique {
  /** « En continuant, vous acceptez les {cgu} et la {confidentialite}. » */
  readonly mentionAvant: string;
  readonly mentionCgu: string;
  readonly mentionEt: string;
  readonly mentionConfidentialite: string;
  readonly mentionApres: string;
  readonly ligneCgu: string;
  readonly ligneCguAide: string;
  readonly ligneConfidentialite: string;
  readonly ligneConfidentialiteAide: string;
  /** Sous le titre, quand le texte n'existe pas encore dans la langue de l'écran. */
  readonly enFrancais: string | null;
}

export const LIBELLES_JURIDIQUE: Readonly<Record<ScreenLanguage, LibellesJuridique>> = {
  fr: {
    mentionAvant: 'En continuant, vous acceptez les ',
    mentionCgu: 'conditions d’utilisation',
    mentionEt: ' et la ',
    mentionConfidentialite: 'politique de confidentialité',
    mentionApres: '.',
    ligneCgu: 'Conditions d’utilisation',
    ligneCguAide: 'Ce qui vous engage, vous et JP',
    ligneConfidentialite: 'Confidentialité',
    ligneConfidentialiteAide: 'Vos données, leur durée, vos droits',
    enFrancais: null,
  },
  mg: {
    mentionAvant: 'Raha manohy ianao dia manaiky ny ',
    mentionCgu: 'fepetra fampiasana',
    mentionEt: ' sy ny ',
    mentionConfidentialite: 'fiarovana ny mombamomba anao',
    mentionApres: '.',
    ligneCgu: 'Fepetra fampiasana',
    ligneCguAide: 'Izay mifamatotra aminao sy JP',
    ligneConfidentialite: 'Fiarovana ny mombamomba',
    ligneConfidentialiteAide: 'Ny mombamomba anao, ny faharetany, ny zonao',
    enFrancais: 'Amin’ny teny frantsay aloha ity lahatsoratra ity.',
  },
};
