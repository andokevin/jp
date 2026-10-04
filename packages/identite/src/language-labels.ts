/**
 * Les libellés du choix de langue — F0.8, repris du design
 * *(docs/design/F0.8-langue.md §4)*
 *
 * ⚠ **Le malgache est proposé, non certifié** — « rindranasa », « faktiora »,
 * « Avereno » en particulier.
 *
 * `languageNameOf` est **identique dans les deux catalogues** : chaque nom de
 * langue est écrit dans sa propre langue. C'est le repère de quelqu'un tombé
 * sur un écran qu'il ne lit pas — traduit, le seul mot qui pourrait le sauver
 * serait dans la langue qu'il ne lit pas. Un test le vérifie.
 *
 * Réutilisés, pas dupliqués : `LABELS[l].languageOf` (« MG » / « FR ») et
 * `LABELS[l].offline`.
 */
import type { ScreenLanguage } from './labels.js';

export interface LanguageLabels {
  readonly languageTitle: string;
  readonly languageEntry: string;
  readonly languageNameOf: Readonly<Record<ScreenLanguage, string>>;
  readonly languageGroupA11y: string;
  readonly languageSwitchA11y: string;
  readonly languageRetry: string;
  readonly languageNote: string;
  readonly languageNoteGuest: string;
  readonly languagePendingOffline: string;
  readonly languageErrorSendFailed: string;
  readonly languageChangedA11y: string;
}

const NOMS = { mg: 'Malagasy', fr: 'Français' } as const;

const MG: LanguageLabels = {
  languageTitle: 'Fiteny',
  languageEntry: 'Fiteny · Langue',
  languageNameOf: NOMS,
  languageGroupA11y: 'Fitenin’ny rindranasa',
  languageSwitchA11y: 'Fitenin’ny efijery',
  languageRetry: 'Avereno',
  languageNote: 'Io fiteny io no hampiasaina amin’ny fampandrenesana sy ny faktiora.',
  languageNoteGuest: 'Ho an’ity finday ity io safidy io.',
  languagePendingOffline:
    'Efa miasa amin’ity finday ity. Havaozina ny kaontinao rehefa tafaverina ny fifandraisana.',
  languageErrorSendFailed:
    'Efa miasa amin’ity finday ity, fa mbola tsy voaova ao amin’ny kaontinao.',
  languageChangedA11y: 'Amin’ny teny malagasy izao ny rindranasa.',
};

const FR: LanguageLabels = {
  languageTitle: 'Langue',
  languageEntry: 'Langue · Fiteny',
  languageNameOf: NOMS,
  languageGroupA11y: 'Langue de l’application',
  languageSwitchA11y: 'Langue de l’écran',
  languageRetry: 'Réessayer',
  languageNote: 'Les notifications et les factures utiliseront cette langue.',
  languageNoteGuest: 'Ce choix vaut pour ce téléphone.',
  languagePendingOffline:
    'Appliqué sur ce téléphone. Votre compte sera mis à jour au retour du réseau.',
  languageErrorSendFailed: 'Appliqué sur ce téléphone, mais pas encore sur votre compte.',
  languageChangedA11y: 'L’application est maintenant en français.',
};

export const LANGUAGE_LABELS: Readonly<Record<ScreenLanguage, LanguageLabels>> = { mg: MG, fr: FR };
