/**
 * V2-2 — la feuille « Promotion » sans écran (F1.9)
 *
 * Le prix barré n'est jamais saisi : c'est le prix d'avant (RB7). La remise
 * et ses bornes viennent du contrat, la même règle que le serveur : le
 * bouton s'éteint dès la frappe plutôt qu'au refus.
 */
import { article } from '@jp/contracts';

import { lirePrix } from './formulaire.js';

/** Le prix de référence d'une fiche : le prix barré d'une promotion en cours, sinon le prix. */
export function prixReference(fiche: Pick<article.ArticleOwn, 'priceAriary' | 'promo'>): number {
  return fiche.promo?.originalPriceAriary ?? fiche.priceAriary;
}

export interface LecturePromo {
  readonly prix: number | null;
  readonly probleme: article.PromoProblem | null;
  /** La remise affichée pendant la frappe ; `0` tant que le prix n'est pas lisible. */
  readonly remise: number;
}

/** Lit le prix tapé contre le prix de référence. */
export function lirePromo(saisie: string, reference: number): LecturePromo {
  const prix = lirePrix(saisie);
  if (prix === null) return { prix: null, probleme: null, remise: 0 };
  return {
    prix,
    probleme: article.problemePromo(reference, prix),
    remise: article.remisePourcent(reference, prix),
  };
}

/** La fin d'une promotion de `jours` jours, vue de `maintenant`, en ISO. */
export function finDans(jours: number, maintenant: Date = new Date()): string {
  return new Date(maintenant.getTime() + jours * 24 * 3_600_000).toISOString();
}

/** La durée la plus proche d'une fin déjà posée (rouvrir la feuille), en jours proposés. */
export function dureeProche(endsAt: string | null, maintenant: Date = new Date()): number {
  const defaut = article.PROMO_DUREES_JOURS[2];
  if (!endsAt) return defaut;
  const reste = (new Date(endsAt).getTime() - maintenant.getTime()) / (24 * 3_600_000);
  return article.PROMO_DUREES_JOURS.reduce((meilleure, d) =>
    Math.abs(d - reste) < Math.abs(meilleure - reste) ? d : meilleure,
  );
}

/** « 12 nov. » — le jour et le mois abrégé, à l'heure du téléphone. */
export function dateCourte(iso: string, mois: readonly string[]): string {
  const d = new Date(iso);
  return `${d.getDate()} ${mois[d.getMonth()] ?? ''}`.trim();
}
