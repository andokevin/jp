/**
 * Les états d'un article et sa catégorie, sans React — F1.7, design §1 à §3
 *
 * L'écran ne propose que ce que le serveur acceptera : les transitions
 * viennent du contrat (`peutPasser`), « Mettre en ligne » s'éteint tant que
 * `missingToPublish` n'est pas vide.
 */
import { article, category } from '@jp/contracts';

import { phrasePourPublier, type LibellesArticle } from './libelles.js';

/** Design §1 — l'état AFFICHÉ : « épuisé » se lit sur le disponible, jamais en base. */
export type EtatAffiche = 'draft' | 'online' | 'sold_out' | 'hidden';

export function etatAffiche(fiche: {
  readonly status: article.ArticleStatus;
  readonly soldOut: boolean;
}): EtatAffiche {
  if (fiche.status === 'online' && fiche.soldOut) return 'sold_out';
  return fiche.status === 'sold_out' ? 'sold_out' : fiche.status;
}

/** Design §2 — la phrase grise sous la pastille. */
export function explicationEtat(l: LibellesArticle, fiche: article.ArticleOwn): string {
  const e = etatAffiche(fiche);
  if (e === 'draft') return phrasePourPublier(l, fiche.missingToPublish) ?? l.pretPublier;
  if (e === 'sold_out') return l.expEpuise;
  if (e === 'hidden') return l.expMasque;
  return l.expEnLigne;
}

export interface ActionEtat {
  readonly vers: article.SettableStatus;
  readonly libelle: string;
  /** « Mettre en ligne » est le bouton principal ; les autres, des liens. */
  readonly principal: boolean;
  readonly actif: boolean;
}

/** Design §2 — les boutons des transitions permises, dans l'ordre du design. */
export function actionsEtat(l: LibellesArticle, fiche: article.ArticleOwn): readonly ActionEtat[] {
  const ordre: readonly (readonly [article.SettableStatus, string])[] = [
    ['online', l.mettreEnLigne],
    ['hidden', l.masquer],
    ['draft', l.brouillonRetour],
  ];
  return ordre
    .filter(([vers]) => vers !== fiche.status && article.peutPasser(fiche.status, vers))
    .map(([vers, libelle]) => ({
      vers,
      libelle,
      principal: vers === 'online',
      actif: vers !== 'online' || fiche.missingToPublish.length === 0,
    }));
}

export interface Groupe {
  readonly groupe: category.Category;
  readonly feuilles: readonly category.Category[];
}

/** Design §3 — les groupes de l'univers et leurs feuilles, dans l'ordre de la liste. */
export function groupesDe(categories: readonly category.Category[]): readonly Groupe[] {
  return categories
    .filter((c) => c.parentId === null)
    .sort((a, b) => a.position - b.position)
    .map((groupe) => ({
      groupe,
      feuilles: categories
        .filter((c) => c.parentId === groupe.id)
        .sort((a, b) => a.position - b.position),
    }))
    .filter((g) => g.feuilles.length > 0);
}

/** « Vêtements · Robes », ou `null` si la catégorie n'est pas dans la liste. */
export function cheminCategorie(
  categories: readonly category.Category[],
  id: string | null,
  langue: string,
): string | null {
  const c = id ? categories.find((x) => x.id === id) : undefined;
  if (!c) return null;
  const parent = c.parentId ? categories.find((x) => x.id === c.parentId) : undefined;
  const nom = category.libelleCategorie(c, langue);
  return parent ? `${category.libelleCategorie(parent, langue)} · ${nom}` : nom;
}
