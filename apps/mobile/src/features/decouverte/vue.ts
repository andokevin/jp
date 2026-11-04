/**
 * Lot B — la découverte, ce qui se décide sans dessiner.
 */
import type { article, discovery } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

/** V2-1 — ce que la personne a choisi : texte, tailles, budget, état, tri. */
export interface Filtres {
  readonly texte: string;
  readonly tailles: readonly string[];
  readonly prixMin: number | null;
  readonly prixMax: number | null;
  readonly etats: readonly article.ClothingCondition[];
  readonly tri: discovery.DiscoverySort;
}

export const FILTRES_VIDES: Filtres = {
  texte: '',
  tailles: [],
  prixMin: null,
  prixMax: null,
  etats: [],
  tri: 'recent',
};

export interface DemandeDecouverte {
  readonly categorie?: string | null;
  readonly curseur?: string | null;
  readonly taille?: number;
  readonly filtres?: Filtres;
}

/** La chaîne de requête — rien d'absent n'est écrit. */
export function requeteDecouverte(d: DemandeDecouverte): string {
  const q = new URLSearchParams();
  if (d.categorie) q.set('categorie', d.categorie);
  const f = d.filtres;
  if (f) {
    if (f.texte.trim()) q.set('q', f.texte.trim());
    if (f.tailles.length) q.set('tailles', f.tailles.join(','));
    if (f.prixMin !== null) q.set('prixMin', String(f.prixMin));
    if (f.prixMax !== null) q.set('prixMax', String(f.prixMax));
    if (f.etats.length) q.set('etats', f.etats.join(','));
    if (f.tri !== 'recent') q.set('tri', f.tri);
  }
  if (d.curseur) q.set('curseur', d.curseur);
  if (d.taille) q.set('taille', String(d.taille));
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** Le nombre affiché sur « Filtres (n) » : tailles, budget, état — le texte et le tri ont leur place. */
export function nombreFiltres(f: Filtres): number {
  return (
    (f.tailles.length ? 1 : 0) +
    (f.prixMin !== null || f.prixMax !== null ? 1 : 0) +
    (f.etats.length ? 1 : 0)
  );
}

/** Une recherche filtre-t-elle les résultats (texte compris) ? */
export function estFiltre(f: Filtres): boolean {
  return f.texte.trim() !== '' || nombreFiltres(f) > 0;
}

/** Ajoute ou bascule une valeur dans une liste (une puce touchée). */
export function basculer<T>(liste: readonly T[], x: T): readonly T[] {
  return liste.includes(x) ? liste.filter((y) => y !== x) : [...liste, x];
}

/** F8.8 — les recherches récentes : la dernière en tête, sans doublon, huit au plus. */
export const RECENTES_MAX = 8;
export function ajouterRecente(liste: readonly string[], texte: string): readonly string[] {
  const t = texte.trim();
  if (!t) return liste;
  return [t, ...liste.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, RECENTES_MAX);
}

/** Relu du magasin : un JSON abîmé ou d'une autre forme rend une liste vide. */
export function lireRecentes(brut: string | null): readonly string[] {
  if (!brut) return [];
  try {
    const v: unknown = JSON.parse(brut);
    return Array.isArray(v)
      ? v.filter((x): x is string => typeof x === 'string').slice(0, RECENTES_MAX)
      : [];
  } catch {
    return [];
  }
}

/** Le budget saisi : des chiffres, ou rien. */
export function lirePrix(texte: string): number | null {
  const c = texte.replace(/[\s.\u00a0\u202fAar]/g, '');
  return /^\d{1,9}$/.test(c) ? Number(c) : null;
}

/**
 * La page suivante, ajoutée : les boutiques et les catégories de la première
 * lecture restent (le serveur ne les renvoie qu'avec elle), une vignette déjà
 * là n'est pas doublée (une publication entre deux pages décale la liste).
 */
export function ajouterNouveautes(
  avant: discovery.Discovery,
  suite: discovery.Discovery['nouveautes'],
): discovery.Discovery {
  const vus = new Set(avant.nouveautes.elements.map((t) => t.id));
  return {
    ...avant,
    nouveautes: {
      elements: [...avant.nouveautes.elements, ...suite.elements.filter((t) => !vus.has(t.id))],
      curseurSuivant: suite.curseurSuivant,
    },
  };
}

export function nomCategorie(c: discovery.DiscoveryCategory, langue: ScreenLanguage): string {
  return langue === 'mg' ? c.mg : c.fr;
}

/** Les vignettes deux par deux — la grille de deux colonnes, sans liste virtualisée. */
export function parDeux<T>(elements: readonly T[]): readonly (readonly [T, T | null])[] {
  const lignes: [T, T | null][] = [];
  for (let i = 0; i < elements.length; i += 2) lignes.push([elements[i]!, elements[i + 1] ?? null]);
  return lignes;
}
