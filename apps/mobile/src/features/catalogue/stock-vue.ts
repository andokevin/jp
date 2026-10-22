/**
 * L'écran « Stock » sans React — F1.6, design §2 et §3
 *
 * Le compteur d'une ligne porte le DISPONIBLE cible (design §6) ; le serveur
 * reçoit le STOCK cible (`disponible + réservé`) et le stock vu (RS-4).
 */
import { article, stock } from '@jp/contracts';

import type { LibellesArticle } from './libelles.js';

/** Le vrai signe moins, pas le tiret du clavier. */
const MOINS = String.fromCharCode(0x2212);

/** « +5 », « −1 », « 0 ». */
export function ecartSigne(n: number): string {
  if (n > 0) return `+${n}`;
  if (n < 0) return `${MOINS}${-n}`;
  return '0';
}

/** « Robe wax · M · Bleu », ou le nom seul. */
export function titreLigne(l: stock.StockRow): string {
  const v = article.libelleVariante(l.size, l.color);
  return v === '—' ? l.articleName : `${l.articleName} · ${v}`;
}

/** La puce de l'état : « Rupture » (rouge), « Bas (2) » (ambre), ou rien. */
export function puceEtat(
  l: LibellesArticle,
  ligne: stock.StockRow,
): { readonly texte: string; readonly ton: 'danger' | 'attention' } | null {
  if (ligne.state === 'out') return { texte: l.rupture, ton: 'danger' };
  if (ligne.state === 'low') return { texte: l.bas(ligne.available), ton: 'attention' };
  return null;
}

/** La correction à envoyer pour un disponible cible, avec le motif choisi. */
export function correction(
  ligne: stock.StockRow,
  disponibleCible: number,
  motif: stock.ManualReason,
): stock.StockSet {
  return {
    quantity: disponibleCible + ligne.reserved,
    expectedStock: ligne.stock,
    reason: motif,
  };
}

/** Les motifs que le sens du changement permet (les autres sont éteints). */
export function motifsPermis(ecart: number): readonly stock.ManualReason[] {
  return stock.MANUAL_REASONS.filter((m) => stock.motifCoherent(m, ecart));
}

/** Design §3 — « Vente −1 », « Réassort +5 », « Réservation expirée +1 ». */
export function libelleMouvement(l: LibellesArticle, m: stock.StockMovement): string {
  const quoi =
    m.type === 'sale'
      ? l.mouvements.vente
      : m.type === 'return_movement'
        ? l.mouvements.retour
        : m.type === 'expiration'
          ? l.mouvements.expiration
          : m.reason === 'reassort' || m.reason === 'correction' || m.reason === 'perte'
            ? l.motifs[m.reason]
            : m.reason === 'grille'
              ? l.mouvements.grille
              : m.reason === 'creation'
                ? l.mouvements.creation
                : l.motifs.correction;
  return `${quoi} ${ecartSigne(m.delta)}`;
}

/** « 5 oct. », à l'heure de Madagascar (UTC+3, sans heure d'été). */
export function dateCourte(l: LibellesArticle, iso: string): string {
  const d = new Date(new Date(iso).getTime() + 3 * 60 * 60 * 1000);
  return `${d.getUTCDate()} ${l.mois[d.getUTCMonth()] ?? ''}`.trim();
}
