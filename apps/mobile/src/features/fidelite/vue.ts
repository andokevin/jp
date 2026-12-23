/** V2-11 — la fidélité côté écran, logique pure (sans React Native). */
import { loyalty } from '@jp/contracts';
import { ariary, formatBare } from '@jp/money';

import type { LibellesFidelite } from './libelles.js';

export const montantAr = (n: number): string => formatBare(ariary(n));

/** « 12 déc. 2026 » — à l'heure de Madagascar. */
export function dateCourte(l: LibellesFidelite, iso: string): string {
  const d = new Date(new Date(iso).getTime() + 3 * 3_600_000);
  return `${d.getUTCDate()} ${l.mois[d.getUTCMonth()] ?? ''} ${d.getUTCFullYear()}`;
}

/** F7.19 — la phrase sous « Vous êtes cliente Or » : ce qui manque, ou la promesse du premier palier. */
export function texteProgression(l: LibellesFidelite, m: loyalty.MyTier): string | null {
  if (!m.visible || !m.next) return null;
  if (!m.tier) return l.premierPalier(m.next.name, m.next.orders);
  return l.encore(
    m.next.orders,
    m.next.amountAriary !== null ? montantAr(m.next.amountAriary) : null,
    m.next.name,
  );
}

/** Ce que l'écran des paliers tient : des chaînes, comme les champs. */
export interface PalierSaisi {
  readonly name: string;
  readonly commandes: string;
  readonly montant: string;
}

export const versSaisie = (t: loyalty.Tier): PalierSaisi => ({
  name: t.name,
  commandes: String(t.ordersThreshold),
  montant: String(t.amountThreshold),
});

const entier = (s: string): number => {
  const n = Number(s.replace(/[\s.]/g, ''));
  return Number.isInteger(n) && n >= 0 ? n : 0;
};

export function versEnvoi(enabled: boolean, paliers: readonly PalierSaisi[]): loyalty.TiersSet {
  return {
    enabled,
    tiers: paliers.map((p) => ({
      name: p.name.trim(),
      ordersThreshold: entier(p.commandes),
      amountThreshold: entier(p.montant),
    })),
  };
}

/** Le premier problème des paliers, en mots — ou `null`. */
export function problemeDe(l: LibellesFidelite, s: loyalty.TiersSet): string | null {
  if (s.tiers.some((t) => t.name.length === 0)) return l.nomVide;
  const p = loyalty.problemePaliers(s.tiers);
  return p ? l.problemes[p] : null;
}

/** L'onglet « Inactives » : trois mois sans commande. */
export const INACTIVES_JOURS = 90;

/** V2-12 (F7.24) — « Votre offre clientes Or : −15 % » ou « Réservée aux clientes VIP : … ». */
export function texteOffre(l: LibellesFidelite, o: loyalty.TierOffer): string {
  const offre =
    o.type === 'percentage' ? l.offre.percentage(o.value) : l.offre.amount(montantAr(o.value));
  return o.eligible ? l.offreMienne(offre, o.tierName) : l.offreAGagner(offre, o.tierName);
}

/** V2-12 (F7.9) — le montant saisi d'un code, ou `null` hors bornes. */
export function montantCode(saisie: string): number | null {
  const n = Number(saisie.replace(/[\s.]/g, ''));
  return Number.isInteger(n) && n >= loyalty.CODE_MONTANT_MIN && n <= loyalty.CODE_MONTANT_MAX
    ? n
    : null;
}
