/** Lot MVP 6 — « Mon argent » côté écran, logique pure. Les montants viennent du serveur. */
import type { payment } from '@jp/contracts';
import { ariary, formatBare } from '@jp/money';

import type { LibellesArticle } from './libelles.js';

/** « 48 760 Ar », signé pour un mouvement : « + 48 760 Ar », « − 20 000 Ar ». */
export function montantArgent(n: number, signe = false): string {
  const v = `${formatBare(ariary(Math.abs(n)))} Ar`;
  if (!signe) return n < 0 ? `− ${v}` : v;
  return n < 0 ? `− ${v}` : `+ ${v}`;
}

/** « Vente · #1042 », « Versement reçu · MV-123 ». */
export function libelleMouvement(
  m: payment.ShopMoney['movements'][number],
  l: LibellesArticle,
): string {
  const quoi = l.mouvementsArgent[m.kind];
  const detail = m.orderNumber ? `#${m.orderNumber}` : m.reference;
  return detail ? `${quoi} · ${detail}` : quoi;
}

// ── Lot R — les retraits ────────────────────────────────────────────────────

/** Pourquoi le bouton « Retirer » n'est pas proposé — ou `null` : il l'est. */
export type BlocageRetrait = 'nonVerifiee' | 'enCours' | 'sousMinimum' | null;

export function blocageRetrait(disponible: number, l: payment.WithdrawalList): BlocageRetrait {
  if (!l.rules.allowed) return 'nonVerifiee';
  if (l.pending) return 'enCours';
  if (disponible < l.rules.minimumAriary) return 'sousMinimum';
  return null;
}

/** « 25 000 », « 25000 Ar », « 25.000 » → 25000 ; rien d'entier : `null`. */
export function lireMontant(texte: string): number | null {
  const chiffres = texte.replace(/[\s.\u00a0\u202fAar]/g, '');
  if (!/^\d{1,9}$/.test(chiffres)) return null;
  return Number(chiffres);
}

/** Ce qui ne va pas dans le montant saisi, avant tout envoi. */
export function fauteMontant(
  montant: number | null,
  disponible: number,
  minimum: number,
): 'vide' | 'sousMinimum' | 'auDela' | null {
  if (montant === null || montant === 0) return 'vide';
  if (montant < minimum) return 'sousMinimum';
  if (montant > disponible) return 'auDela';
  return null;
}

/** La phrase d'une faute, avec son montant. */
export function texteFaute(
  faute: NonNullable<ReturnType<typeof fauteMontant>>,
  disponible: number,
  minimum: number,
  l: LibellesArticle,
): string {
  if (faute === 'vide') return l.retraitVide;
  if (faute === 'sousMinimum')
    return l.retraitSousMinimum.replace('{montant}', montantArgent(minimum));
  return l.retraitAuDela.replace('{montant}', montantArgent(disponible));
}

/** « Versé · MP2611.0001 », « Refusé · Numéro injoignable », « Demandé ». */
export function statutRetrait(w: payment.Withdrawal, l: LibellesArticle): string {
  const statut = l.statutsRetrait[w.status];
  const detail =
    w.status === 'paid' ? w.reference : w.status === 'refused' ? w.refusedReason : null;
  return detail ? `${statut} · ${detail}` : statut;
}
