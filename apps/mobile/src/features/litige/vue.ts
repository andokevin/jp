/** F6.3 / F6.4 — le signalement côté écran, logique pure. */
import { dispute, type order } from '@jp/contracts';
import { ApiRequestFailed, Offline } from '@jp/identite';

import type { LibellesLitige } from './libelles.js';

/** RS-1 — l'acheteuse peut signaler : le colis est parti, aucun dossier n'est ouvert. */
export function signalable(c: Pick<order.Order, 'status' | 'dispute'>): boolean {
  if (c.dispute && c.dispute.status !== 'resolved') return false;
  return (dispute.SIGNALABLE as readonly string[]).includes(c.status);
}

/** Le lien de la commande : « Il y a un problème », le suivi d'un dossier, ou rien. */
export function lienSignalement(
  c: Pick<order.Order, 'status' | 'dispute'>,
  l: LibellesLitige,
  pourBoutique: boolean,
): string | null {
  if (c.dispute) return `${l.entreeSuivi} · ${l.statuts[c.dispute.status]}`;
  if (pourBoutique) return null;
  return signalable(c) ? l.entreeAcheteuse : null;
}

/** La phrase sous l'en-tête : ce que le dossier pèse, ou sa date de règlement. */
export function mentionDossier(
  d: Pick<dispute.Dispute, 'countsInScore' | 'role' | 'resolvedAt'>,
  l: LibellesLitige,
  date: (iso: string) => string,
): string {
  if (d.resolvedAt) return l.regleLe.replace('{date}', date(d.resolvedAt));
  return d.role === 'buyer' ? l.compteAcheteuse : l.compteBoutique;
}

/** La saisie d'ouverture, ou `null` tant qu'il manque le motif ou 10 caractères. */
export function saisieOuverture(
  motif: dispute.DisputeReason | null,
  description: string,
  photoIds: readonly string[],
): dispute.DisputeOpen | null {
  const d = description.trim();
  if (!motif || d.length < 10) return null;
  return {
    reason: motif,
    description: d.slice(0, dispute.DISPUTE_TEXT_MAX),
    photoIds: photoIds.slice(0, dispute.DISPUTE_PHOTOS_MAX),
  };
}

export function erreurLitige(e: unknown, l: LibellesLitige): string {
  if (e instanceof Offline) return l.horsLigne;
  const code = e instanceof ApiRequestFailed ? e.body?.code : undefined;
  return code && code in l.erreurs ? l.erreurs[code as keyof LibellesLitige['erreurs']] : l.erreur;
}

// ── F6.1 — les avis ──────────────────────────────────────────────────────────

/** « ★★★★☆ » */
export const etoiles = (note: number): string =>
  '★'.repeat(Math.max(0, Math.min(5, note))) + '☆'.repeat(5 - Math.max(0, Math.min(5, note)));

/** Le lien de la commande (acheteuse) : « Donner mon avis », l'avis donné, ou rien. */
export function lienAvis(
  c: Pick<order.Order, 'status' | 'review'>,
  l: LibellesLitige,
): { readonly libelle: string; readonly actif: boolean } | null {
  if (c.review)
    return { libelle: l.avisDonne.replace('{etoiles}', etoiles(c.review.note)), actif: false };
  return c.status === 'confirmed' ? { libelle: l.avisEntree, actif: true } : null;
}

/** La saisie de l'avis, ou `null` sans note. */
export function saisieAvis(
  note: number | null,
  taille: dispute.SizeFit | null,
  texte: string,
): dispute.ReviewCreate | null {
  if (note === null || note < 1 || note > 5) return null;
  const t = texte.trim();
  return { note, sizeFit: taille, text: t ? t.slice(0, dispute.REVIEW_TEXT_MAX) : null };
}

export function erreurAvis(e: unknown, l: LibellesLitige): string {
  if (e instanceof Offline) return l.horsLigne;
  const code = e instanceof ApiRequestFailed ? e.body?.code : undefined;
  return code && code in l.erreursAvis
    ? l.erreursAvis[code as keyof LibellesLitige['erreursAvis']]
    : l.erreur;
}
