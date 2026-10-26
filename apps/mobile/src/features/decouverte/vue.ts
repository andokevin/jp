/**
 * Lot B — la découverte, ce qui se décide sans dessiner.
 */
import type { discovery } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

export interface DemandeDecouverte {
  readonly categorie?: string | null;
  readonly curseur?: string | null;
  readonly taille?: number;
}

/** La chaîne de requête — rien d'absent n'est écrit. */
export function requeteDecouverte(d: DemandeDecouverte): string {
  const q = new URLSearchParams();
  if (d.categorie) q.set('categorie', d.categorie);
  if (d.curseur) q.set('curseur', d.curseur);
  if (d.taille) q.set('taille', String(d.taille));
  const s = q.toString();
  return s ? `?${s}` : '';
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
