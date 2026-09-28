/**
 * Les libellés de l'économie de données — F0.9, repris du design
 * *(docs/design/F0.9-economie.md §4)*
 *
 * ⚠ **Le malgache est proposé, non certifié** — « data » gardé tel quel (le
 * mot des forfaits), « Alefaso », « fomba maivana ».
 *
 * Réutilisés, pas dupliqués : `LABELS[l].offline`, et de `LANGUAGE_LABELS` les
 * quatre phrases « appliqué sur ce téléphone / pas encore sur le compte »
 * (`languageRetry`, `languagePendingOffline`, `languageErrorSendFailed`,
 * `languageNoteGuest`), vraies mot pour mot ici aussi.
 */
import type { ScreenLanguage } from './labels.js';

export interface DataSaverLabels {
  readonly dataSaverTitle: string;
  readonly dataSaverHelp: string;
  readonly dataSaverChangesOn: string;
  readonly dataSaverChangesOff: string;
  readonly dataSaverChangeImages: string;
  readonly dataSaverChangeQuality: string;
  readonly dataSaverChangeAutoplay: string;
  readonly dataSaverChangePreload: string;
  readonly dataSaverNote: string;
  readonly dataSaverBannerText: string;
  readonly dataSaverBannerActivate: string;
  readonly dataSaverBannerActivateA11y: string;
  readonly dataSaverBannerDismissA11y: string;
  readonly dataSaverBannerDone: string;
  readonly dataSaverBannerChange: string;
}

const MG: DataSaverLabels = {
  dataSaverTitle: 'Fitsitsiana data',
  dataSaverHelp: 'Sary maivana, horonan-tsary tsy mandeha ho azy',
  dataSaverChangesOn: 'Ireto no miova izao',
  dataSaverChangesOff: 'Ireto no hiova raha alefa',
  dataSaverChangeImages:
    'Sary maivana no hita ao amin’ny lisitra. Kitiho ny iray raha te hahita azy mazava.',
  dataSaverChangeQuality: 'Ambany ny kalitaon’ny horonan-tsary.',
  dataSaverChangeAutoplay: 'Tsy mandeha ho azy intsony ny horonan-tsary : kitiho raha hijery.',
  dataSaverChangePreload: 'Ny votoaty manaraka ihany no alaina mialoha.',
  dataSaverNote: 'Ho maivana koa ny fampandrenesana tonga aminao.',
  dataSaverBannerText: 'Miadana ny fifandraisana — alefa ny fomba maivana ?',
  dataSaverBannerActivate: 'Alefaso',
  dataSaverBannerActivateA11y: 'Alefaso ny fitsitsiana data',
  dataSaverBannerDismissA11y: 'Afeno mandritra ny 24 ora',
  dataSaverBannerDone: 'Mandeha ny fitsitsiana data.',
  dataSaverBannerChange: 'Ovay',
};

const FR: DataSaverLabels = {
  dataSaverTitle: 'Économie de données',
  dataSaverHelp: 'Images allégées, vidéos sans lecture automatique',
  dataSaverChangesOn: 'Ce qui change maintenant',
  dataSaverChangesOff: 'Ce qui changera une fois activé',
  dataSaverChangeImages:
    'Les images des listes s’affichent en aperçu léger. Touchez-en une pour la voir nette.',
  dataSaverChangeQuality: 'Les vidéos démarrent en basse qualité.',
  dataSaverChangeAutoplay: 'Les vidéos ne se lancent plus seules : touchez pour les lire.',
  dataSaverChangePreload: 'Le fil ne charge à l’avance que le contenu suivant.',
  dataSaverNote: 'Les notifications que vous recevez seront aussi allégées.',
  dataSaverBannerText: 'Connexion lente — passer en mode léger ?',
  dataSaverBannerActivate: 'Activer',
  dataSaverBannerActivateA11y: 'Activer l’économie de données',
  dataSaverBannerDismissA11y: 'Masquer pendant 24 heures',
  dataSaverBannerDone: 'Économie de données activée.',
  dataSaverBannerChange: 'Modifier',
};

export const DATA_SAVER_LABELS: Readonly<Record<ScreenLanguage, DataSaverLabels>> = {
  mg: MG,
  fr: FR,
};
