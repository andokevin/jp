/**
 * Contrat — le résumé de boutique, F0.7
 *
 * **Toute réponse qui affiche une boutique embarque ce schéma** au lieu de
 * redéclarer ses champs *(spec F0.7 technique §4)*. C'est ce qui rend le badge
 * « Boutique vérifiée » présent aux huit emplacements sans qu'une route puisse
 * l'oublier : un champ absent ne compile pas.
 *
 * ⚠ Identifiants de schéma en anglais, **clés JSON en français** — la
 * convention du dépôt.
 */
import { z } from 'zod';
import { idSchema } from './common.js';

/**
 * Les quatre états de vérification d'une boutique, tels que la base les porte
 * (`shop.verification_status`).
 *
 * **Ils ne sortent jamais de l'API** *(spec F0.7 D2)* : « refusée » ou « en
 * attente » sont des informations sur la démarche d'une personne, que seule la
 * boutique elle-même voit *(F0.6)*. Ce type ne sert qu'à l'entrée de
 * `toShopSummary`.
 */
export const SHOP_VERIFICATION_STATUSES = [
  'unverified',
  'pending',
  'verified',
  'rejected',
] as const;
export type ShopVerificationStatus = (typeof SHOP_VERIFICATION_STATUSES)[number];

/**
 * Le résumé de boutique.
 *
 * **`.strict()` n'est pas une coquetterie.** Par défaut, Zod *supprime* en
 * silence une clé inconnue : une réponse qui laisserait fuir
 * `verification_status` passerait la validation, et le test qui devait la
 * repérer ne verrait rien. Strict, elle échoue — l'invariant 2 de la spec
 * F0.7 est tenu par la validation, pas par la relecture.
 */
export const ShopSummarySchema = z
  .object({
    id: idSchema,
    nom: z.string().min(1),
    slug: z.string().min(1),
    logoUrl: z.string().url().nullable(),
    /** Le badge « Boutique vérifiée ». `true` si et seulement si `verified`. */
    verifiee: z.boolean(),
  })
  .strict();
export type ShopSummary = z.infer<typeof ShopSummarySchema>;

/** La ligne `shop` telle qu'une projection de liste la sélectionne. */
export interface ShopRow {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly logoUrl: string | null;
  readonly verificationStatus: ShopVerificationStatus;
}

/**
 * La projection — **le seul endroit où la règle du badge s'écrit** *(spec F0.7
 * D1)*. Toutes les projections de boutique du serveur passent par elle ; une
 * seconde écriture de `=== 'verified'` ailleurs finirait par diverger.
 */
export function toShopSummary(row: ShopRow): ShopSummary {
  return {
    id: row.id,
    nom: row.name,
    slug: row.slug,
    logoUrl: row.logoUrl,
    verifiee: row.verificationStatus === 'verified',
  };
}
