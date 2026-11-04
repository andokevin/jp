/**
 * V2-2 — la création en lot, sans écran (F1.3)
 *
 * Deux temps : les photos partent une à une (`file-photos.ts`), puis un
 * brouillon par photo est créé d'un coup ; ensuite la file de complétion,
 * fiche après fiche, avec **report de la saisie précédente** — un arrivage
 * de trente robes a souvent le même prix, la même catégorie, le même état.
 */
import { article } from '@jp/contracts';

import { facultatif, lirePrix, saisiePrix } from './formulaire.js';

/** Ce que la file de complétion demande pour une fiche. */
export interface SaisieLot {
  readonly nom: string;
  readonly prix: string;
  readonly categorie: string | null;
  readonly condition: article.ClothingCondition | null;
  /** Vide : l'article garde sa taille (`taille_unique`). */
  readonly taille: string;
}

/**
 * La saisie de départ d'une fiche : son nom (provisoire, à remplacer), et le
 * prix, la catégorie, l'état, la taille repris de la fiche PRÉCÉDENTE quand
 * il y en a une — sinon ceux de la fiche.
 */
export function saisieDepart(fiche: article.ArticleOwn, precedente: SaisieLot | null): SaisieLot {
  const taille = fiche.variants.length === 1 ? (fiche.variants[0]?.size ?? '') : '';
  return {
    nom: fiche.name,
    prix: precedente?.prix ?? saisiePrix(String(fiche.priceAriary)),
    categorie: precedente?.categorie ?? fiche.categoryId,
    condition: precedente?.condition ?? fiche.condition,
    taille: precedente?.taille ?? (taille === article.SIZE_ONE ? '' : taille),
  };
}

/** La saisie peut-elle partir ? Un nom et un prix lisibles. */
export function saisieValide(s: SaisieLot): boolean {
  return s.nom.trim().length > 0 && lirePrix(s.prix) !== null;
}

/** Le `PATCH` d'une fiche complétée : seulement ce qui change, `null` si rien. */
export function patchLot(s: SaisieLot, fiche: article.ArticleOwn): article.ArticlePatch | null {
  const patch: Record<string, unknown> = {};
  const nom = s.nom.trim();
  if (nom !== fiche.name) patch['name'] = nom;
  const prix = lirePrix(s.prix);
  if (prix !== null && prix !== fiche.priceAriary) patch['priceAriary'] = prix;
  if (s.categorie !== fiche.categoryId) patch['categoryId'] = s.categorie;
  if (s.condition !== fiche.condition) patch['condition'] = s.condition;
  return Object.keys(patch).length > 0 ? (patch as article.ArticlePatch) : null;
}

/**
 * La grille d'une fiche complétée, si la taille saisie change : une seule
 * case, la quantité en place gardée. `null` : rien à envoyer.
 */
export function grilleLot(s: SaisieLot, fiche: article.ArticleOwn): article.VariantGrid | null {
  const voulue = article.normaliserTaille(facultatif(s.taille) ?? '');
  const actuelle = fiche.variants.length === 1 ? fiche.variants[0] : undefined;
  if (actuelle && actuelle.size === voulue && actuelle.color === '') return null;
  const quantite = fiche.variants.reduce((n, v) => n + v.stock, 0);
  return { variants: [{ size: voulue, color: '', quantity: quantite }] };
}

/** « 7 sur 30 » : les fiches complétées (ou passées) sur le total. */
export function progression(
  ids: readonly string[],
  faites: ReadonlySet<string>,
): { readonly faites: number; readonly total: number } {
  return { faites: ids.filter((id) => faites.has(id)).length, total: ids.length };
}

/** La prochaine fiche à compléter après `depuis`, en bouclant ; `null` si toutes sont faites. */
export function prochaineFiche(
  ids: readonly string[],
  faites: ReadonlySet<string>,
  depuis: number,
): number | null {
  for (let pas = 1; pas <= ids.length; pas += 1) {
    const k = (depuis + pas) % ids.length;
    if (!faites.has(ids[k]!)) return k;
  }
  return null;
}
