/**
 * Contrat — la fidélité : rang client (F7.18), paliers (F7.6), « Mes
 * clientes » (F7.5), mon palier côté acheteuse (F7.19)
 *
 * Décidé le 2026-11-05 :
 *
 * - **Récence** : seuls les achats confirmés des 12 derniers mois comptent ;
 *   la cliente est prévenue 30 jours avant de perdre son palier (R-R10).
 * - **Score** : 1 point par 1 000 Ar confirmés, 10 points par commande,
 *   moins 20 points par commande annulée après paiement (R-R3).
 * - **Paliers par défaut** : Bronze 1 commande · Argent 3 commandes ou
 *   100 000 Ar · Or 6 ou 300 000 Ar · VIP 12 ou 800 000 Ar.
 *
 * Le rang est **par boutique**, jamais global (R-R1) ; seules les commandes
 * confirmées comptent (R-R2). Un palier n'annonce aucun avantage tant que
 * les promotions ciblées (F7.24) n'existent pas : un avantage annoncé doit
 * être réellement appliqué (R-R9).
 */
import { z } from 'zod';

export const DOMAINE = 'fidelite' as const;

/** R-R3 — la fenêtre de récence. */
export const FENETRE_MOIS = 12;
export const POINTS_PAR_1000_AR = 1;
export const POINTS_PAR_COMMANDE = 10;
export const POINTS_PAR_ANNULATION = 20;
/** R-R10 — prévenir ce nombre de jours avant la perte d'un palier. */
export const AVERTISSEMENT_JOURS = 30;
/** R-R6 — en dessous, l'écran est à l'état de démarrage : aucun palmarès. */
export const CLIENTES_MIN = 5;
export const PALIERS_MIN = 2;
export const PALIERS_MAX = 6;
export const NOTE_MAX = 1000;
export const NOM_PALIER_MAX = 30;

/** R-R3 — le score, en une phrase : points d'achats et de commandes, moins les annulations. */
export function scoreDe(s: {
  readonly montant: number;
  readonly commandes: number;
  readonly annulations: number;
}): number {
  return Math.max(
    0,
    Math.floor(s.montant / 1000) * POINTS_PAR_1000_AR +
      s.commandes * POINTS_PAR_COMMANDE -
      s.annulations * POINTS_PAR_ANNULATION,
  );
}

/** Un seuil à 0 n'est pas un critère. Un palier est atteint par l'un OU l'autre. */
export interface Seuils {
  readonly amountThreshold: number;
  readonly ordersThreshold: number;
}

export function atteint(t: Seuils, montant: number, commandes: number): boolean {
  return (
    (t.amountThreshold > 0 && montant >= t.amountThreshold) ||
    (t.ordersThreshold > 0 && commandes >= t.ordersThreshold)
  );
}

/** Le plus haut palier atteint (la liste est dans l'ordre des rangs), ou `null`. */
export function palierDe<T extends Seuils>(
  paliers: readonly T[],
  montant: number,
  commandes: number,
): T | null {
  let retenu: T | null = null;
  for (const p of paliers) if (atteint(p, montant, commandes)) retenu = p;
  return retenu;
}

/** F7.19 — ce qui manque pour le palier suivant, sur chacun des deux critères. */
export function manque(
  t: Seuils,
  montant: number,
  commandes: number,
): { readonly orders: number | null; readonly amountAriary: number | null } {
  return {
    orders: t.ordersThreshold > 0 ? Math.max(0, t.ordersThreshold - commandes) : null,
    amountAriary: t.amountThreshold > 0 ? Math.max(0, t.amountThreshold - montant) : null,
  };
}

/** Les quatre paliers par défaut, du plus bas au plus haut. */
export const PALIERS_DEFAUT: readonly Seuils[] = [
  { ordersThreshold: 1, amountThreshold: 0 },
  { ordersThreshold: 3, amountThreshold: 100_000 },
  { ordersThreshold: 6, amountThreshold: 300_000 },
  { ordersThreshold: 12, amountThreshold: 800_000 },
];
export const NOMS_PALIERS_DEFAUT = {
  fr: ['Bronze', 'Argent', 'Or', 'VIP'],
  mg: ['Bronze', 'Volafotsy', 'Volamena', 'VIP'],
  en: ['Bronze', 'Silver', 'Gold', 'VIP'],
} as const;

const instant = z.iso.datetime({ offset: true });
const seuil = z.number().int().min(0).max(1_000_000_000);

export const TierSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  rankOrder: z.number().int().min(1),
  amountThreshold: z.number().int().min(0),
  ordersThreshold: z.number().int().min(0),
});
export type Tier = z.infer<typeof TierSchema>;

/** `GET /boutique/paliers`. */
export const TiersSchema = z.object({
  /** R-R4 — la fidélisation est désactivable ; la liste de clientes reste utile sans elle. */
  enabled: z.boolean(),
  tiers: z.array(TierSchema),
});
export type Tiers = z.infer<typeof TiersSchema>;

export const TIERS_PROBLEMS = ['seuil_vide', 'ordre'] as const;
export type TiersProblem = (typeof TIERS_PROBLEMS)[number];

/** `PUT /boutique/paliers` — l'état cible : activation et paliers, du plus bas au plus haut. */
export const TiersSetSchema = z
  .object({
    enabled: z.boolean(),
    tiers: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(NOM_PALIER_MAX),
            amountThreshold: seuil,
            ordersThreshold: seuil,
          })
          .strict(),
      )
      .min(PALIERS_MIN)
      .max(PALIERS_MAX),
  })
  .strict();
export type TiersSet = z.infer<typeof TiersSetSchema>;

/**
 * Chaque palier a au moins un seuil, et chacun est plus exigeant que le
 * précédent sur les critères qu'ils ont en commun. Appelée par le serveur
 * ET par l'écran.
 */
export function problemePaliers(tiers: readonly Seuils[]): TiersProblem | null {
  for (const t of tiers) if (t.amountThreshold <= 0 && t.ordersThreshold <= 0) return 'seuil_vide';
  for (let i = 1; i < tiers.length; i += 1) {
    const a = tiers[i - 1]!;
    const b = tiers[i]!;
    const plusDur = (x: number, y: number) => x === 0 || y === 0 || y > x;
    if (!plusDur(a.amountThreshold, b.amountThreshold)) return 'ordre';
    if (!plusDur(a.ordersThreshold, b.ordersThreshold)) return 'ordre';
  }
  return null;
}

const palierCourt = z.object({ id: z.uuid(), name: z.string(), rankOrder: z.number().int() });

/** Une ligne de « Mes clientes » : rien qui viendrait d'une autre boutique (R-R1). */
export const CustomerSchema = z.object({
  userId: z.uuid(),
  firstName: z.string().nullable(),
  photoUrl: z.url().nullable(),
  /** `null` : fidélisation coupée, état de démarrage, ou aucun palier atteint. */
  tier: palierCourt.nullable(),
  score: z.number().int().min(0),
  /** Sur la fenêtre de 12 mois. */
  amountAriary: z.number().int().min(0),
  orders: z.number().int().min(0),
  lastOrderAt: instant.nullable(),
});
export type Customer = z.infer<typeof CustomerSchema>;

export const CUSTOMER_SORTS = ['rang', 'mois', 'recentes'] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];

/** `GET /boutique/clientes?tri=&palier=&inactivesJours=&curseur=`. */
export const CustomerListQuerySchema = z.object({
  tri: z.enum(CUSTOMER_SORTS).default('rang'),
  palier: z.uuid().optional(),
  /** « Inactives depuis X jours » : dernière commande plus ancienne. */
  inactivesJours: z.coerce.number().int().min(1).max(3650).optional(),
  curseur: z.string().max(200).optional(),
});
export type CustomerListQuery = z.infer<typeof CustomerListQuerySchema>;

export const CustomerListSchema = z.object({
  /** R-R6 — moins de cinq clientes : pas de classement, un message. */
  starting: z.boolean(),
  /** Toutes les clientes de la boutique (filtres non compris). */
  count: z.number().int().min(0),
  elements: z.array(CustomerSchema),
  curseurSuivant: z.string().nullable(),
});
export type CustomerList = z.infer<typeof CustomerListSchema>;

/** `GET /boutique/clientes/:id` — la fiche (F7.5). */
export const CustomerDetailSchema = z.object({
  customer: CustomerSchema,
  /** Les commandes chez CETTE boutique, les plus récentes d'abord. */
  orders: z.array(
    z.object({
      id: z.uuid(),
      number: z.string(),
      status: z.string(),
      totalAriary: z.number().int(),
      createdAt: instant,
    }),
  ),
  sizes: z.array(z.string()),
  favoriteArticles: z.array(
    z.object({ id: z.uuid(), name: z.string(), quantity: z.number().int() }),
  ),
  disputes: z.number().int().min(0),
  cancellationsAfterPayment: z.number().int().min(0),
  /** **Jamais visible de la cliente.** */
  note: z.string().nullable(),
  /** R-R10 — le palier tient jusqu'à… sans nouvelle commande ; `null` : aucun palier. */
  tierKeptUntil: instant.nullable(),
  /** V2-12 (F7.9) — les codes envoyés à cette cliente, les plus récents d'abord. */
  codes: z.array(z.lazy(() => PersonalCodeSchema)).default([]),
});
export type CustomerDetail = z.infer<typeof CustomerDetailSchema>;

/** `PUT /boutique/clientes/:id/note` — vide ou `null` : effacée. */
export const CustomerNoteSetSchema = z
  .object({ text: z.string().trim().max(NOTE_MAX).nullable() })
  .strict();
export type CustomerNoteSet = z.infer<typeof CustomerNoteSetSchema>;

/** `GET /boutiques/:ref/mon-palier` — F7.19, pour la cliente connectée. */
export const MyTierSchema = z.object({
  /** `false` : fidélisation coupée ou en démarrage — rien à montrer. */
  visible: z.boolean(),
  tier: z.object({ name: z.string(), rankOrder: z.number().int() }).nullable(),
  next: z
    .object({
      name: z.string(),
      orders: z.number().int().nullable(),
      amountAriary: z.number().int().nullable(),
    })
    .nullable(),
  keptUntil: instant.nullable(),
  amountAriary: z.number().int().min(0),
  orders: z.number().int().min(0),
  /** V2-12 (F7.24) — les offres de palier en cours, les miennes et celles à gagner. */
  offers: z.array(z.lazy(() => TierOfferSchema)).default([]),
  /** V2-12 (F7.9) — mes codes chez cette boutique, encore utilisables. */
  codes: z.array(z.lazy(() => PersonalCodeSchema)).default([]),
});
export type MyTier = z.infer<typeof MyTierSchema>;

// ── V2-12 — les codes personnels (F7.9) et les offres de palier (F7.24) ───────

/** `JC` puis six caractères sans ambiguïté (l'alphabet du parrainage) : se dicte. */
export const CODE_PERSONNEL = /^JC[A-HJKMNP-Z2-9]{6}$/;
export const CODE_MONTANT_MIN = 500;
export const CODE_MONTANT_MAX = 200_000;
export const CODE_JOURS_MIN = 7;
export const CODE_JOURS_MAX = 90;

/** `POST /boutique/clientes/:id/codes` — « Envoyer un code » depuis la fiche. */
export const CodeSendSchema = z
  .object({
    amountAriary: z.number().int().min(CODE_MONTANT_MIN).max(CODE_MONTANT_MAX),
    days: z.number().int().min(CODE_JOURS_MIN).max(CODE_JOURS_MAX).default(30),
  })
  .strict();
export type CodeSend = z.infer<typeof CodeSendSchema>;

export const CODE_STATUSES = ['disponible', 'reserve', 'utilise', 'expire'] as const;
export type CodeStatus = (typeof CODE_STATUSES)[number];

/**
 * Un code personnel : nominatif, à usage unique (R-U6), posé TOUT SEUL sur
 * la prochaine commande chez la boutique ; il revient si elle est annulée.
 */
export const PersonalCodeSchema = z.object({
  code: z.string().regex(CODE_PERSONNEL),
  amountAriary: z.number().int().min(1),
  expiresAt: instant,
  /** `reserve` : posé sur une commande pas encore payée. */
  status: z.enum(CODE_STATUSES),
});
export type PersonalCode = z.infer<typeof PersonalCodeSchema>;

/** Une offre réservée à un palier, telle que la vitrine l'annonce (visible, grisée si hors palier). */
export const TierOfferSchema = z.object({
  type: z.enum(['percentage', 'amount']),
  value: z.number().int().min(1),
  scope: z.enum(['shop', 'category', 'selection']),
  tierName: z.string(),
  tierRank: z.number().int().min(1),
  /** La personne connectée y a droit maintenant. */
  eligible: z.boolean(),
  endsAt: instant,
});
export type TierOffer = z.infer<typeof TierOfferSchema>;

export const PATHS = {
  clientes: '/boutique/clientes',
  codes: (id = ':id') => `/boutique/clientes/${id}/codes`,
  cliente: (id = ':id') => `/boutique/clientes/${id}`,
  note: (id = ':id') => `/boutique/clientes/${id}/note`,
  paliers: '/boutique/paliers',
  monPalier: (ref = ':ref') =>
    `/boutiques/${ref === ':ref' ? ref : encodeURIComponent(ref)}/mon-palier`,
} as const;
