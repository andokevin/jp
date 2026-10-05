/**
 * La grille de variantes à l'écran — F1.2, design §2
 *
 * Fonctions pures, sans React : l'écran tient un `EtatGrille` et l'envoie au
 * serveur par `casesDe`. La grille est le produit COMPLET tailles × couleurs
 * (design §6) : une case à 0 est une variante épuisée, visible (RV-5).
 *
 * Les quantités sont gardées en texte, par clé de variante, même pour une
 * taille décochée : la recocher rend ce qu'on avait tapé.
 */
import { article } from '@jp/contracts';

import type { LibellesArticle } from './libelles.js';

/** Design §2 — 90 % des articles de mode ; une taille libre s'ajoute en plus. */
export const TAILLES_PROPOSEES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;
export const COULEURS_PROPOSEES = [
  'Noir',
  'Blanc',
  'Bleu',
  'Rouge',
  'Vert',
  'Rose',
  'Beige',
  'Jaune',
] as const;

export interface EtatGrille {
  /** Normalisées, dans l'ordre du vêtement (RV-8). Vide : `taille_unique`. */
  readonly tailles: readonly string[];
  /** Normalisées, dans l'ordre choisi. Vide : sans couleur. */
  readonly couleurs: readonly string[];
  /** La saisie de chaque case, par `cleVariante`. Absente : « 0 ». */
  readonly quantites: Readonly<Record<string, string>>;
}

/** Une ligne par taille ; aucune : la seule ligne `taille_unique`. */
export const lignesDe = (e: EtatGrille): readonly string[] =>
  e.tailles.length > 0 ? e.tailles : [article.SIZE_ONE];

/** Une colonne par couleur ; aucune : la seule colonne « sans couleur ». */
export const colonnesDe = (e: EtatGrille): readonly string[] =>
  e.couleurs.length > 0 ? e.couleurs : [''];

/** Le cas simple de F1.1 : ni taille ni couleur, une seule quantité. */
export const estSimple = (e: EtatGrille): boolean =>
  e.tailles.length === 0 && e.couleurs.length === 0;

/** La grille d'un nouvel article : une case, la quantité du champ de la fiche. */
export function grilleSimple(quantite: number): EtatGrille {
  return {
    tailles: [],
    couleurs: [],
    quantites: { [article.cleVariante(article.SIZE_ONE, '')]: String(quantite) },
  };
}

/** La grille d'un article existant, depuis ses variantes actives. */
export function depuisVariantes(variantes: readonly article.VariantOwn[]): EtatGrille {
  const tailles = [...new Set(variantes.map((v) => v.size))]
    .filter((t) => t !== article.SIZE_ONE)
    .sort(article.comparerTailles);
  const couleurs = [...new Set(variantes.map((v) => v.color))]
    .filter((c) => c.length > 0)
    .sort((a, b) => a.localeCompare(b, 'fr'));
  const quantites: Record<string, string> = {};
  for (const v of variantes) quantites[article.cleVariante(v.size, v.color)] = String(v.stock);
  return { tailles, couleurs, quantites };
}

/** La saisie d'une case. */
export const saisieDe = (e: EtatGrille, taille: string, couleur: string): string =>
  e.quantites[article.cleVariante(taille, couleur)] ?? '0';

/** Coche ou décoche une taille (normalisée) ; les tailles restent dans l'ordre du vêtement. */
export function basculerTaille(e: EtatGrille, brute: string): EtatGrille {
  const t = article.normaliserTaille(brute);
  if (t === article.SIZE_ONE) return e;
  const tailles = e.tailles.includes(t)
    ? e.tailles.filter((x) => x !== t)
    : [...e.tailles, t].sort(article.comparerTailles);
  return { ...e, tailles };
}

/** Ajoute ou retire une couleur (normalisée). */
export function basculerCouleur(e: EtatGrille, brute: string): EtatGrille {
  const c = article.normaliserCouleur(brute);
  if (c.length === 0) return e;
  const couleurs = e.couleurs.includes(c) ? e.couleurs.filter((x) => x !== c) : [...e.couleurs, c];
  return { ...e, couleurs };
}

/** Ajoute une taille libre (« 38 ») ; déjà là, rien ne change — jamais une bascule. */
export function ajouterTaille(e: EtatGrille, brute: string): EtatGrille {
  return e.tailles.includes(article.normaliserTaille(brute)) ? e : basculerTaille(e, brute);
}

/** Ajoute une couleur libre ; déjà là, rien ne change. */
export function ajouterCouleur(e: EtatGrille, brute: string): EtatGrille {
  return e.couleurs.includes(article.normaliserCouleur(brute)) ? e : basculerCouleur(e, brute);
}

/** La saisie d'une case : chiffres seulement, quatre au plus (QUANTITY_MAX). */
export function saisirQuantite(
  e: EtatGrille,
  taille: string,
  couleur: string,
  brute: string,
): EtatGrille {
  return {
    ...e,
    quantites: {
      ...e.quantites,
      [article.cleVariante(taille, couleur)]: brute.replace(/\D/g, '').slice(0, 4),
    },
  };
}

/** « Tout à 1 », « Tout à 0 » : chaque case VISIBLE. */
export function toutA(e: EtatGrille, n: number): EtatGrille {
  const quantites = { ...e.quantites };
  for (const t of lignesDe(e)) {
    for (const c of colonnesDe(e)) quantites[article.cleVariante(t, c)] = String(n);
  }
  return { ...e, quantites };
}

const lire = (saisie: string): number | null => {
  if (!/^\d{1,4}$/.test(saisie)) return null;
  const n = Number(saisie);
  return n <= article.QUANTITY_MAX ? n : null;
};

/** Les cases à envoyer (`VariantGrid.variants`), ou `null` si une case est vide ou illisible. */
export function casesDe(e: EtatGrille): article.VariantCell[] | null {
  const cases: article.VariantCell[] = [];
  for (const size of lignesDe(e)) {
    for (const color of colonnesDe(e)) {
      const quantity = lire(saisieDe(e, size, color));
      if (quantity === null) return null;
      cases.push({ size, color, quantity });
    }
  }
  return cases;
}

/** Le résumé « 6 variantes · 9 pièces » : les cases illisibles comptent zéro pièce. */
export function totaux(e: EtatGrille): { readonly variantes: number; readonly pieces: number } {
  let pieces = 0;
  for (const t of lignesDe(e)) {
    for (const c of colonnesDe(e)) pieces += lire(saisieDe(e, t, c)) ?? 0;
  }
  return { variantes: lignesDe(e).length * colonnesDe(e).length, pieces };
}

/** Une variante réservée que la grille ferait descendre sous son réservé — ou retirerait. */
export interface Blocage {
  readonly libelle: string;
  readonly reserved: number;
}

/**
 * RV-4 — ce que le serveur refuserait (`VARIANTE_RESERVEE`), vu avant l'envoi :
 * une variante réservée absente de la grille, ou dont la case est sous son
 * réservé. Les variantes viennent de la dernière fiche lue.
 */
export function blocagesDe(
  e: EtatGrille,
  variantes: readonly article.VariantOwn[],
): readonly Blocage[] {
  const visibles = new Set(
    lignesDe(e).flatMap((t) => colonnesDe(e).map((c) => article.cleVariante(t, c))),
  );
  return variantes
    .filter((v) => {
      if (v.reserved === 0) return false;
      const cle = article.cleVariante(v.size, v.color);
      if (!visibles.has(cle)) return true;
      const n = lire(e.quantites[cle] ?? '0');
      return n !== null && n < v.reserved;
    })
    .map((v) => ({ libelle: article.libelleVariante(v.size, v.color), reserved: v.reserved }));
}

/** Le pied de la grille peut-il s'allumer ? (design §2) */
export function grillePrete(e: EtatGrille, variantes: readonly article.VariantOwn[]): boolean {
  const cases = casesDe(e);
  return (
    cases !== null &&
    article.problemeGrille(cases) === null &&
    blocagesDe(e, variantes).length === 0
  );
}

/** Design §1 — « Taille unique · 3 pièces », « S, M, L × Bleu, Noir · 9 pièces ». */
export function phraseGrille(l: LibellesArticle, e: EtatGrille): string {
  const { pieces } = totaux(e);
  const tailles = e.tailles.length > 0 ? e.tailles.join(', ') : l.tailleUnique;
  const quoi = e.couleurs.length > 0 ? `${tailles} × ${e.couleurs.join(', ')}` : tailles;
  return `${quoi} · ${l.pieces(pieces)}`;
}
