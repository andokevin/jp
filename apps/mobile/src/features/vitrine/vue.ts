/**
 * F1.11 — la vitrine vue de l'écran : ce qui se calcule sans React, éprouvé
 * à part (`vitrine.test.ts`).
 */
import type { article, storefront } from '@jp/contracts';
import { share } from '@jp/contracts';
import { formatBare, ariary } from '@jp/money';

import type { LibellesVitrine } from './libelles.js';

/** Le lien public d'une vitrine, celui qu'on partage (design §5) — le contrat en décide. */
export const lienVitrine = share.lienVitrine;

/** « 1 240 » : le groupement des milliers, comme les prix. */
export const nombre = (n: number) => formatBare(ariary(n));

/** « 4,8 » : une décimale, à la virgule, sans flottant affiché (4.8 → 48 dixièmes). */
export function uneDecimale(x: number): string {
  const dixiemes = Math.round(x * 10);
  return `${Math.trunc(dixiemes / 10)},${Math.abs(dixiemes % 10)}`;
}

/** Une colonne de chiffres de l'en-tête : la valeur en gros, la légende dessous. */
export interface Colonne {
  readonly valeur: string;
  readonly legende: string;
  /** Revue — ce que lit le lecteur d'écran (« 4,8 sur 5 », pas « étoile noire »). */
  readonly lu: string;
}

/**
 * Design §1 — les trois colonnes : la note (ou « Nouvelle boutique » sans
 * vente honorée — jamais un score de 0, RV-7), les abonnés, le délai.
 */
export function colonnes(l: LibellesVitrine, h: storefront.StorefrontHeader): readonly Colonne[] {
  const legendeNote =
    h.rating.count === 0 ? l.aucunAvis : l.avis.replace('{n}', nombre(h.rating.count));
  const note: Colonne =
    h.trustScore === null && h.rating.count === 0
      ? { valeur: '—', legende: l.nouvelle, lu: l.nouvelle }
      : h.rating.average === null
        ? { valeur: '—', legende: legendeNote, lu: legendeNote }
        : {
            valeur: `${uneDecimale(h.rating.average)} ★`,
            legende: legendeNote,
            lu: `${l.surCinq.replace('{n}', uneDecimale(h.rating.average))}, ${legendeNote}`,
          };
  // F5.9 (RD-2) — mesuré, ou déclaré par la boutique ; « — » sinon.
  const jours = h.shippingDelay?.days ?? null;
  const delai = jours === null ? '—' : jours === 1 ? l.jour : l.jours.replace('{n}', String(jours));
  const abonnes = nombre(h.followersCount);
  return [
    note,
    { valeur: abonnes, legende: l.abonnes, lu: `${abonnes} ${l.abonnes}` },
    { valeur: delai, legende: l.expedition, lu: `${delai} ${l.expedition}` },
  ];
}

/** « Sur JP depuis septembre 2026 » — sans `Intl` (absent de certains Hermes). */
export function depuis(l: LibellesVitrine, iso: string): string {
  const d = new Date(iso);
  return l.depuis.replace('{mois}', `${l.mois[d.getUTCMonth()] ?? ''} ${d.getUTCFullYear()}`);
}

/** L'initiale du logo absent : la première lettre ou le premier chiffre du nom. */
export function initiale(nom: string): string {
  const c = [...nom.normalize('NFD').replace(/[̀-ͯ]/g, '')].find((x) => /[\p{L}\p{N}]/u.test(x));
  return (c ?? 'J').toUpperCase();
}

/** Les onglets, dans l'ordre (design §2). */
export const ONGLETS = ['articles', 'directs', 'avis', 'apropos'] as const;
export type Onglet = (typeof ONGLETS)[number];

/**
 * Design §4 — hors ligne, la dernière vitrine lue. Une mémoire de l'écran,
 * bornée : on garde les dix dernières boutiques, la plus ancienne sort.
 * *Écarté* : le disque — une vitrine vieillit vite (prix, épuisé), et un
 * affichage périmé reste marqué comme tel.
 */
export class MemoireVitrines {
  private readonly lues = new Map<string, storefront.Storefront>();

  constructor(private readonly max = 10) {}

  garder(ref: string, v: storefront.Storefront): void {
    // Revue — chaque adresse (celle demandée, l'identifiant, le slug) est
    // retirée puis remise : une `Map` garde l'ordre d'insertion, et une
    // clé seulement réécrite ne passerait pas en fin de liste.
    for (const cle of new Set([ref, v.header.boutique.id, v.header.boutique.slug])) {
      this.lues.delete(cle);
      this.lues.set(cle, v);
    }
    while (this.lues.size > this.max * 3) {
      const plusAncienne = this.lues.keys().next().value;
      if (plusAncienne === undefined) break;
      this.lues.delete(plusAncienne);
    }
  }

  retrouver(ref: string): storefront.Storefront | null {
    return this.lues.get(ref) ?? null;
  }
}

/**
 * Revue — la même mémoire pour les fiches (design §4 : « idem » hors ligne).
 * Bornée à cinquante ; la plus ancienne sort.
 */
export class MemoireFiches {
  private readonly lues = new Map<string, storefront.ArticlePublic>();

  constructor(private readonly max = 50) {}

  garder(f: storefront.ArticlePublic): void {
    this.lues.delete(f.id);
    this.lues.set(f.id, f);
    while (this.lues.size > this.max) {
      const plusAncienne = this.lues.keys().next().value;
      if (plusAncienne === undefined) break;
      this.lues.delete(plusAncienne);
    }
  }

  retrouver(id: string): storefront.ArticlePublic | null {
    return this.lues.get(id.toLowerCase()) ?? this.lues.get(id) ?? null;
  }
}

export const MEMOIRE_FICHES = new MemoireFiches();

/** Une mémoire pour toute l'application : l'écran se démonte, elle reste. */
export const MEMOIRE = new MemoireVitrines();

/**
 * Ajoute une page à la grille déjà affichée, sans doublon : une page relue
 * après un « Réessayer » ne répète pas ses vignettes.
 */
export function ajouterPage<T extends { readonly id: string }>(
  deja: readonly T[],
  page: readonly T[],
): readonly T[] {
  const vus = new Set(deja.map((x) => x.id));
  return [...deja, ...page.filter((x) => !vus.has(x.id))];
}

/**
 * F1.19 (design §2) — « vendredi 18:00 » dans les 7 jours, sinon
 * « 12/10 · 18:00 ». Heure locale de l'appareil.
 */
export function quandDirect(
  l: LibellesVitrine,
  iso: string,
  maintenant: Date = new Date(),
): string {
  const d = new Date(iso);
  const deux = (n: number) => String(n).padStart(2, '0');
  const heure = `${deux(d.getHours())}:${deux(d.getMinutes())}`;
  // Revue — l'écart en jours de CALENDRIER (minuit à minuit), pas en
  // millisecondes : jeudi prochain 9 h n'est pas « jeudi 09:00 » un jeudi.
  const minuit = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const jours = Math.round((minuit(d) - minuit(maintenant)) / 86_400_000);
  if (jours === 0) return `${l.aujourdhui} ${heure}`;
  if (jours === 1) return `${l.demain} ${heure}`;
  if (jours > 1 && jours < 7) return `${l.joursSemaine[d.getDay()] ?? ''} ${heure}`;
  return `${deux(d.getDate())}/${deux(d.getMonth() + 1)} · ${heure}`;
}

/**
 * V2-2 (F1.9) — la fin d'une promotion, dite à l'acheteuse : « encore 5 h »
 * le dernier jour, « jusqu'au 12 novembre » avant. `null` si elle est finie.
 */
export function finPromo(
  l: Pick<LibellesVitrine, 'promoJusquau' | 'promoHeures' | 'mois'>,
  endsAt: string,
  maintenant: Date = new Date(),
): string | null {
  const fin = new Date(endsAt);
  const resteMs = fin.getTime() - maintenant.getTime();
  if (resteMs <= 0) return null;
  if (resteMs < 24 * 3_600_000) {
    return l.promoHeures.replace('{n}', String(Math.max(1, Math.ceil(resteMs / 3_600_000))));
  }
  return l.promoJusquau.replace('{date}', `${fin.getDate()} ${l.mois[fin.getMonth()] ?? ''}`);
}

/** V2-2 (F1.9) — le prix lu par le lecteur d'écran : « 36 000 Ar, au lieu de 45 000 Ar, −20 % ». */
export function prixLu(
  l: Pick<LibellesVitrine, 'auLieuDe'>,
  prix: number,
  promo: article.Promo | null,
): string {
  const p = `${nombre(prix)} Ar`;
  if (!promo) return p;
  const avant = l.auLieuDe.replace('{prix}', `${nombre(promo.originalPriceAriary)} Ar`);
  return `${p}, ${avant}, −${promo.percent} %`;
}
