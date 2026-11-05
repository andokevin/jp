/**
 * Contrat — le parrainage (V2-9 : F7.12)
 *
 * Deux parrainages distincts, décidés le 2026-11-05 :
 *
 * - **Acheteuse** : l'amie invitée a une réduction sur sa première commande
 *   (10 %, plafond 10 000 Ar) ; la marraine reçoit un **bon** (5 000 Ar,
 *   90 jours) quand cette commande est **confirmée** — pas à l'inscription,
 *   sinon on paie des inscriptions creuses.
 * - **Boutique** : quand la boutique invitée fait sa **première vente**, la
 *   commission de JP sur les ventes de la marraine est divisée par deux
 *   pendant 30 jours.
 *
 * Tout est payé par JP : la boutique touche toujours son dû complet. Les
 * montants sont des paramètres d'exploitation (`parrainage_*`), réglables
 * sans déploiement. R-U7 : sur une ligne déjà en promotion, seule la
 * meilleure des deux remises s'applique, jamais l'addition.
 */
import { z } from 'zod';

export const DOMAINE = 'parrainage' as const;

export const REFERRAL_TYPES = ['acheteuse', 'boutique'] as const;
export type ReferralType = (typeof REFERRAL_TYPES)[number];

/** `JP` puis six caractères sans ambiguïté (ni 0/O ni 1/I/L) : se dicte au téléphone. */
export const ALPHABET_PARRAINAGE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_PARRAINAGE = /^JP[A-HJKMNP-Z2-9]{6}$/;

/** Ce que tape l'invitée : espaces, tirets et minuscules acceptés. */
export function normaliserCode(brut: string): string {
  return brut.toUpperCase().replace(/[\s-]/g, '');
}

/** `POST /moi/parrainage/filleul` — « J'ai un code ». */
export const ReferralJoinSchema = z
  .object({
    code: z
      .string()
      .max(20)
      .transform(normaliserCode)
      .pipe(z.string().regex(CODE_PARRAINAGE, 'format')),
  })
  .strict();
export type ReferralJoin = z.infer<typeof ReferralJoinSchema>;

const instant = z.iso.datetime({ offset: true });

export const VOUCHER_STATUSES = ['disponible', 'reserve', 'utilise', 'expire'] as const;
export type VoucherStatus = (typeof VOUCHER_STATUSES)[number];

export const VoucherSchema = z.object({
  id: z.uuid(),
  amountAriary: z.number().int().min(1),
  expiresAt: instant,
  /** `reserve` : posé sur une commande pas encore payée (il revient si elle est annulée). */
  status: z.enum(VOUCHER_STATUSES),
});
export type Voucher = z.infer<typeof VoucherSchema>;

const compteur = z.object({
  pending: z.number().int().min(0),
  validated: z.number().int().min(0),
});

/** `GET /moi/parrainage` — mes codes, mes filleules, mes bons, mes avantages. */
export const ReferralSummarySchema = z.object({
  codes: z.object({
    acheteuse: z.string().regex(CODE_PARRAINAGE),
    /** `null` sans boutique. */
    boutique: z.string().regex(CODE_PARRAINAGE).nullable(),
  }),
  filleules: z.object({ acheteuse: compteur, boutique: compteur }),
  vouchers: z.array(VoucherSchema),
  /** La commission réduite de ma boutique court jusqu'à… ; `null` : aucune. */
  commissionReducedUntil: instant.nullable(),
  /** Mes propres parrainages (j'ai été invitée), par type. */
  invitee: z.array(
    z.object({ type: z.enum(REFERRAL_TYPES), status: z.enum(['pending', 'validated']) }),
  ),
  /** Les règles du moment, pour les afficher telles quelles. */
  rules: z.object({
    discountPercent: z.number().int().min(0),
    discountMaxAriary: z.number().int().min(0),
    voucherAriary: z.number().int().min(0),
    voucherDays: z.number().int().min(0),
    voucherMinOrderAriary: z.number().int().min(0),
    commissionDays: z.number().int().min(0),
  }),
  /** Ma réduction de filleule attend ma première commande. */
  discountAvailable: z.boolean(),
});
export type ReferralSummary = z.infer<typeof ReferralSummarySchema>;

export const PATHS = {
  parrainage: '/moi/parrainage',
  filleul: '/moi/parrainage/filleul',
} as const;
