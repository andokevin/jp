/**
 * F0.12 — la microcopie du blocage. Source : `docs/specs/F0.12-blocage.md` §6.
 * Malagasy à faire relire : « voasakana », « fanesorana ny fanakanana ».
 */
import type { ScreenLanguage } from './labels.js';

export interface BlockLabels {
  readonly title: string;
  readonly explanation: string;
  readonly empty: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly unblock: string;
  readonly unblockFailed: string;
  readonly moreFailed: string;
  readonly more: string;
  readonly offline: string;
  readonly deletedAccount: string;
  readonly noName: string;
  readonly since: (date: string) => string;
  /** Le jour du mois : « 1er » en français, « 1 » en malagasy. */
  readonly day: (d: number) => string;
  readonly months: readonly string[];
  readonly confirmTitle: (name: string) => string;
  readonly confirmBody: (name: string) => string;
  readonly confirmBlock: string;
  readonly cancel: string;
}

export const BLOCK_LABELS: Readonly<Record<ScreenLanguage, BlockLabels>> = {
  fr: {
    title: 'Personnes bloquées',
    explanation:
      'Elles ne voient plus vos contenus, et vous ne voyez plus les leurs. Vos commandes en cours continuent.',
    empty: 'Vous n’avez bloqué personne.',
    loading: 'Chargement…',
    loadFailed: 'La liste n’a pas pu être chargée.',
    retry: 'Réessayer',
    unblock: 'Débloquer',
    unblockFailed: 'Le déblocage n’a pas abouti. Réessayez.',
    moreFailed: 'La suite n’a pas pu être chargée.',
    more: 'Afficher plus',
    offline: 'Hors ligne.',
    deletedAccount: 'Compte supprimé',
    noName: 'Compte sans prénom',
    since: (date) => `Depuis le ${date}`,
    day: (d) => (d === 1 ? '1er' : String(d)),
    months: [
      'janv.',
      'févr.',
      'mars',
      'avr.',
      'mai',
      'juin',
      'juil.',
      'août',
      'sept.',
      'oct.',
      'nov.',
      'déc.',
    ],
    confirmTitle: (name) => `Bloquer ${name} ?`,
    confirmBody: (name) =>
      `Vous ne verrez plus ses contenus et ${name} ne verra plus les vôtres. Nous ne préviendrons pas ${name}. Vos commandes en cours continuent.`,
    confirmBlock: 'Bloquer',
    cancel: 'Annuler',
  },
  mg: {
    title: 'Olona voasakana',
    explanation:
      'Tsy mahita ny votoatinao intsony izy ireo, ary tsy hitanao intsony ny azy. Mitohy ihany ny kaomandinao efa natomboka.',
    empty: 'Tsy nisy olona nosakananao.',
    loading: 'Andraso kely…',
    loadFailed: 'Tsy voaray ny lisitra.',
    retry: 'Andramo indray',
    unblock: 'Esory ny fanakanana',
    unblockFailed: 'Tsy vita ny fanesorana ny fanakanana. Andramo indray.',
    moreFailed: 'Tsy voaray ny tohiny.',
    more: 'Hijery bebe kokoa',
    offline: 'Tsy misy tambajotra.',
    deletedAccount: 'Kaonty voafafa',
    noName: 'Kaonty tsy misy anarana',
    since: (date) => `Hatramin'ny ${date}`,
    day: (d) => String(d),
    months: [
      'Jan.',
      'Feb.',
      'Mar.',
      'Apr.',
      'Mey',
      'Jon.',
      'Jol.',
      'Aog.',
      'Sep.',
      'Okt.',
      'Nov.',
      'Des.',
    ],
    confirmTitle: (name) => `Hanakana an'i ${name} ve?`,
    confirmBody: (name) =>
      `Tsy ho hitanao intsony ny votoatiny ary tsy ho hitan'i ${name} intsony ny anao. Tsy ho ampahafantarina izany i ${name}. Mitohy ihany ny kaomandinao efa natomboka.`,
    confirmBlock: 'Sakanana',
    cancel: 'Aoka ihany',
  },
};

/**
 * Le nom d'une ligne : le prénom ; « Compte supprimé » pour un compte
 * anonymisé (RB-7) ; « Compte sans prénom » pour un compte qui ne l'a jamais
 * donné — plutôt qu'une ligne vide, et sans le dire supprimé à tort.
 */
export function blockedName(
  item: { readonly firstName: string | null; readonly deleted: boolean },
  t: BlockLabels,
): string {
  if (item.deleted) return t.deletedAccount;
  return item.firstName || t.noName;
}

/**
 * « Depuis le 3 oct. 2026 ». Écrit à la main et non par `Intl` : Hermes
 * (le moteur JavaScript d'Android) ne connaît pas le malagasy, et `Intl`
 * retomberait sur l'anglais. En heure LOCALE de l'appareil.
 */
export function blockedSince(ms: number, t: BlockLabels): string {
  const d = new Date(ms);
  return t.since(`${t.day(d.getDate())} ${t.months[d.getMonth()] ?? ''} ${d.getFullYear()}`);
}
