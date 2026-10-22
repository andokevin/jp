/**
 * F3.1 / F3.2 — le panier côté écran, logique pure (spec §6). Aucun montant
 * n'est calculé ici : ils viennent tous du serveur (RB7) ; on ne fait que
 * les mettre en mots.
 */
import type { address, cart } from '@jp/contracts';
import { ariary, formatBare } from '@jp/money';

import type { LibellesPanier } from './libelles.js';

/** « 175 500 » — un montant du serveur, mis en forme. */
export const montant = (n: number): string => formatBare(ariary(n));

/**
 * L'adresse des frais : celle choisie si elle est encore au carnet, sinon la
 * plus récente (le carnet est trié ainsi), sinon aucune.
 */
export function adresseChoisie(
  items: readonly address.Address[],
  choix: string | null,
): address.Address | null {
  return items.find((a) => a.id === choix) ?? items[0] ?? null;
}

export function nomAdresse(a: address.Address, l: LibellesPanier): string {
  return `${a.label.trim() || l.adresseSansNom} · ${a.neighborhood}`;
}

export function texteDelai(jours: number, l: LibellesPanier): string {
  return jours === 1 ? l.unJour : l.jours.replace('{n}', String(jours));
}

/** La ligne « Livraison » d'une boutique : montant et délai, offerte, pas ici, à choisir. */
export function texteLivraison(
  d: cart.CartDelivery,
  l: LibellesPanier,
): { readonly texte: string; readonly montant: string; readonly alerte: boolean } {
  switch (d.status) {
    case 'sansAdresse':
      return { texte: l.livraison, montant: l.aChoisir, alerte: false };
    case 'nonLivrable':
      return { texte: l.nonLivrable.replace('{zone}', d.zone.name), montant: '—', alerte: true };
    case 'livrable':
      return {
        texte: `${d.amountAriary === 0 ? l.offerte : l.livraison} · ${texteDelai(d.transitDays, l)}`,
        montant: `${montant(d.amountAriary)} Ar`,
        alerte: false,
      };
  }
}

/** « 24 oct. » — une date calendaire `AAAA-MM-JJ`, sans fuseau à convertir. */
export function dateCourte(jour: string, mois: readonly string[]): string {
  const [, m, j] = jour.split('-');
  return `${Number(j)} ${mois[Number(m) - 1] ?? ''}`;
}

/**
 * F5.9 (RD-3) — la ligne d'estimation d'une boutique : « Livré vers le 24 oct.
 * (préparation 2 j + transport 1 j) », la mention du délai déclaré, ou
 * « pas encore connu ». `null` tant que l'adresse manque (les frais le disent).
 */
export function texteEstimation(
  g: Pick<cart.CartGroup, 'shippingDelay' | 'deliveredBy' | 'delivery'>,
  l: LibellesPanier,
): string | null {
  if (!g.shippingDelay) return l.delaiInconnu;
  if (!g.deliveredBy || g.delivery.status !== 'livrable') return null;
  const detail = l.decomposition
    .replace('{p}', String(g.shippingDelay.days))
    .replace('{t}', String(g.delivery.transitDays));
  const annonce = g.shippingDelay.source === 'declared' ? `, ${l.delaiAnnonceBoutique}` : '';
  return `${l.livreVers.replace('{date}', dateCourte(g.deliveredBy, l.moisCourts))} (${detail}${annonce})`;
}

/** Pourquoi le total n'est pas encore payable ; `null` : rien ne bloque. */
export function motifBlocage(c: cart.Cart): 'vide' | 'sansAdresse' | 'nonLivrable' | null {
  if (c.groups.length === 0) return 'vide';
  if (c.groups.some((g) => g.delivery.status === 'nonLivrable')) return 'nonLivrable';
  if (c.totalAriary === null) return 'sansAdresse';
  return null;
}

/** DP-11 — le nombre de confirmations, annoncé avant l'écran de paiement. */
export function texteConfirmations(n: number, l: LibellesPanier): string | null {
  if (n === 0) return null;
  return n === 1 ? l.unPaiement : l.paiements.replace('{n}', String(n));
}

/**
 * Dans combien de millisecondes relire : à la première échéance d'une ligne
 * qui court (une suspendue ne court pas), une demi-seconde après — le
 * serveur dit alors qu'elle n'y est plus. `null` : rien ne court.
 */
export function prochaineRelectureMs(c: cart.Cart): number | null {
  const restes = c.groups.flatMap((g) =>
    g.lines.flatMap((l) =>
      !l.reservation.suspended && l.reservation.remainingS !== null
        ? [l.reservation.remainingS]
        : [],
    ),
  );
  return restes.length === 0 ? null : Math.min(...restes) * 1000 + 500;
}

export interface LigneExpiree {
  readonly reservationId: string;
  readonly articleId: string;
  readonly variantId: string;
  readonly quantite: number;
  readonly nom: string;
}

/**
 * F3.10 — les lignes parties du panier **parce que leur temps est fini** :
 * absentes de la nouvelle lecture, non retirées par l'acheteuse, non
 * suspendues, et dont le décompte (`ecouleS` depuis l'ancienne lecture)
 * était au bout. Une ligne payée (F4) partira aussi : elle n'était pas au bout.
 */
export function expireesEntre(
  avant: cart.Cart | null,
  apres: cart.Cart,
  retirees: ReadonlySet<string>,
  ecouleS: number,
): LigneExpiree[] {
  if (!avant) return [];
  const restantes = new Set(apres.groups.flatMap((g) => g.lines.map((l) => l.reservation.id)));
  return avant.groups.flatMap((g) =>
    g.lines.flatMap((l) => {
      const r = l.reservation;
      const auBout = !r.suspended && r.remainingS !== null && r.remainingS - ecouleS <= 1;
      return !restantes.has(r.id) && !retirees.has(r.id) && auBout
        ? [
            {
              reservationId: r.id,
              articleId: l.articleId,
              variantId: r.variantId,
              quantite: r.quantity,
              nom: l.name,
            },
          ]
        : [];
    }),
  );
}
