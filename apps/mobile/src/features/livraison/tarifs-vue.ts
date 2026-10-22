/**
 * F3.5 — la grille de la vendeuse, logique pure (spec §6) : ce qui est
 * tapé, ce qui est fautif, ce qui a changé. À part des composants : vitest
 * ne charge pas React Native.
 */
import { shipping } from '@jp/contracts';
import { ariary, formatBare, fromText } from '@jp/money';

import type { LibellesFrais } from './libelles-frais.js';

/** Ce que la vendeuse a tapé, zone par zone ; `''` = elle n'y livre pas. */
export type Saisie = Readonly<Record<string, string>>;

export function saisieDe(zones: readonly shipping.DeliveryZoneRate[]): Saisie {
  return Object.fromEntries(
    zones.map((z) => [z.zoneId, z.amountAriary === null ? '' : formatBare(ariary(z.amountAriary))]),
  );
}

/** Le montant d'une saisie : `null` pour vide, `undefined` pour illisible ou hors bornes. */
export function montantDe(texte: string): number | null | undefined {
  if (texte.trim() === '') return null;
  try {
    const n = fromText(texte);
    return n >= 0 && n <= shipping.DELIVERY_FEE_MAX ? n : undefined;
  } catch {
    return undefined;
  }
}

export const fautives = (s: Saisie): readonly string[] =>
  Object.keys(s).filter((id) => montantDe(s[id]!) === undefined);

/**
 * Le corps du `PUT` : seules les zones changées. `null` si rien n'a changé
 * ou si une saisie est fautive — rien à envoyer.
 */
export function grilleModifiee(
  zones: readonly shipping.DeliveryZoneRate[],
  s: Saisie,
): shipping.DeliveryRatesPut | null {
  const rates: { zoneId: string; amountAriary: number | null }[] = [];
  for (const z of zones) {
    const m = montantDe(s[z.zoneId] ?? '');
    if (m === undefined) return null;
    if (m !== z.amountAriary) rates.push({ zoneId: z.zoneId, amountAriary: m });
  }
  return rates.length > 0 ? { rates } : null;
}

/** Sous le champ : « Livraison offerte » à 0, « Vous ne livrez pas ici » vide. */
export function indication(texte: string, l: LibellesFrais): string | null {
  const m = montantDe(texte);
  if (m === undefined) return l.horsBornes;
  if (m === null) return l.pasIci;
  return m === 0 ? l.offerte : null;
}

/** « Tana centre · 1 jour » */
export function enteteZone(z: shipping.DeliveryZoneRate, l: LibellesFrais): string {
  const delai = z.transitDays === 1 ? l.unJour : l.jours.replace('{n}', String(z.transitDays));
  return `${z.name} · ${delai}`;
}
