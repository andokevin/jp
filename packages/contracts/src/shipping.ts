/**
 * Contrat — livraison
 *
 * Schémas Zod du domaine. **Le serveur valide avec, les clients infèrent
 * leurs types depuis.** Un changement ici doit casser le typage des
 * clients : c’est la preuve que le contrat est réellement partagé.
 *
 * F3.5 — les zones de livraison de référence et leurs tarifs. Spec :
 * docs/specs/F3.5-frais-par-zone.md. **Source unique** des zones : le seed
 * les écrit en base (rejouable), l'API les sert, l'écran les lit.
 */

import { z } from 'zod';
import type { Language } from '@jp/i18n';

export const DOMAINE = 'livraison' as const;

// ── Le quartier, écrit d'une seule façon (RZ-2, D2) ─────────────────────────

/**
 * La forme de comparaison d'un quartier : minuscules, sans accents, sans
 * espace ni ponctuation. « Analamahitsy », « ANALAMAHITSY » et « Analamahitsy »
 * se valent ; « 67 ha », « 67ha » et « 67-Ha » aussi (revue : un espace de
 * plus ou de moins ne doit pas envoyer l'adresse au repli). Le quartier de
 * l'adresse reste tel que saisi ; seule la comparaison passe par ici.
 */
export function normaliserQuartier(saisie: string): string {
  return (
    saisie
      .normalize('NFD')
      // Les diacritiques combinants (U+0300 à U+036F), en échappement :
      // littéraux, ils sont invisibles à la relecture.
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[\s\-_.,'’]+/g, '')
  );
}

// ── Les zones de référence (RZ-1, D1) ───────────────────────────────────────

export interface ZoneDefinition {
  readonly id: string;
  readonly position: number;
  readonly fr: string;
  readonly mg: string;
  /** Les quartiers, tels qu'on les écrit ; stockés normalisés. */
  readonly quartiers: readonly string[];
  readonly transitDays: number;
  /** Le repli : reçoit tout quartier qu'aucune autre zone ne connaît. */
  readonly fallback: boolean;
}

/** Premier jet — la liste des quartiers est à valider par l'équipe. */
export const ZONES_LIVRAISON = [
  {
    id: '01920000-0000-7000-8000-00000000d001',
    position: 1,
    fr: 'Tana centre',
    mg: 'Afovoan-tanàna',
    quartiers: [
      'Analakely',
      'Isoraka',
      'Antaninarenina',
      'Tsaralalana',
      'Behoririka',
      'Ambohijatovo',
      'Mahamasina',
      'Ampefiloha',
      'Faravohitra',
      'Ankadifotsy',
      'Andravoahangy',
      'Besarety',
      'Anosy',
      'Ambondrona',
      'Antsahavola',
      'Ambatonakanga',
      'Andohalo',
    ],
    transitDays: 1,
    fallback: false,
  },
  {
    id: '01920000-0000-7000-8000-00000000d002',
    position: 2,
    fr: 'Tana périphérie',
    mg: 'Manodidina an-drenivohitra',
    quartiers: [
      'Ivandry',
      'Analamahitsy',
      'Ankorondrano',
      'Ambatobe',
      'Ambohipo',
      'Ankatso',
      'Ampitatafika',
      'Andoharanofotsy',
      'Itaosy',
      'Ambohimanarina',
      'Ambohibao',
      'Talatamaty',
      'Ivato',
      'Andraharo',
      'Anosizato',
      '67 ha',
      'Ankazomanga',
    ],
    transitDays: 1,
    fallback: false,
  },
  {
    id: '01920000-0000-7000-8000-00000000d003',
    position: 3,
    fr: 'Autres quartiers et villes',
    mg: 'Toerana sy tanàna hafa',
    quartiers: [],
    transitDays: 3,
    fallback: true,
  },
] as const satisfies readonly ZoneDefinition[];

export type ZoneId = (typeof ZONES_LIVRAISON)[number]['id'];

/** RZ-3 — un entier d'ariary, de 0 (offerte) à ce plafond. */
export const DELIVERY_FEE_MAX = 500_000;

/** Le nom d'une zone dans la langue de l'écran ; `null` pour un identifiant inconnu. */
export function nomZone(id: string, langue: Language): string | null {
  const d = ZONES_LIVRAISON.find((x) => x.id === id);
  if (!d) return null;
  return langue === 'mg' ? d.mg : d.fr;
}

// ── Les tarifs de la boutique (RZ-3, D3) ────────────────────────────────────

const montant = z.number().int().min(0).max(DELIVERY_FEE_MAX);

/** `GET /boutique/tarifs-livraison` : chaque zone, et le tarif de la boutique ou `null`. */
export const DeliveryZoneRateSchema = z.object({
  zoneId: z.uuid(),
  name: z.string(),
  neighborhoods: z.array(z.string()),
  transitDays: z.number().int().nonnegative(),
  fallback: z.boolean(),
  /** `null` : la boutique ne livre pas dans cette zone. */
  amountAriary: montant.nullable(),
});
export type DeliveryZoneRate = z.infer<typeof DeliveryZoneRateSchema>;

export const DeliveryRatesSchema = z.object({ zones: z.array(DeliveryZoneRateSchema) });
export type DeliveryRates = z.infer<typeof DeliveryRatesSchema>;

/**
 * `PUT /boutique/tarifs-livraison` : les zones listées seulement (revue — ce
 * n'est pas la grille entière) ; une zone absente de la liste garde son
 * tarif, `null` le retire. Une zone deux fois : 400.
 */
export const DeliveryRatesPutSchema = z
  .object({
    rates: z
      .array(z.object({ zoneId: z.uuid(), amountAriary: montant.nullable() }).strict())
      .max(ZONES_LIVRAISON.length)
      .refine((r) => new Set(r.map((x) => x.zoneId)).size === r.length, {
        message: 'Une zone apparaît deux fois.',
      }),
  })
  .strict();
export type DeliveryRatesPut = z.infer<typeof DeliveryRatesPutSchema>;

// ── Le calcul (RZ-4, RZ-5) ──────────────────────────────────────────────────

export const DeliveryFeeQuerySchema = z.object({ shopId: z.uuid(), addressId: z.uuid() }).strict();
export type DeliveryFeeQuery = z.infer<typeof DeliveryFeeQuerySchema>;

const zoneVue = z.object({ id: z.uuid(), name: z.string() });

/** `GET /livraison/frais` : un montant, ou « ne livre pas ici » — jamais « à découvrir » (P4). */
export const DeliveryFeeSchema = z.discriminatedUnion('deliverable', [
  z.object({
    deliverable: z.literal(true),
    zone: zoneVue,
    amountAriary: montant,
    transitDays: z.number().int().nonnegative(),
  }),
  z.object({ deliverable: z.literal(false), zone: zoneVue }),
]);
export type DeliveryFee = z.infer<typeof DeliveryFeeSchema>;

// ── F5.9 — le délai annoncé avant l'achat (RD-1 à RD-4) ─────────────────────

/** RD-2 — le délai est « mesuré » à partir de 3 expéditions. */
export const SHIPPING_DELAY_MIN_SAMPLE = 3;
/** RD-2 — le délai déclaré par la boutique : 1 à 14 jours. */
export const DECLARED_SHIPPING_DAYS_MAX = 14;

/**
 * F5.9 — le délai de préparation que voit l'acheteuse : mesuré sur les
 * expéditions passées, ou déclaré par la boutique (et dit comme tel).
 */
export const ShippingDelaySchema = z.object({
  hours: z.number().int().min(0),
  /** Arrondi au-dessus, 1 au moins. */
  days: z.number().int().min(1),
  source: z.enum(['measured', 'declared']),
  /** Le nombre d'expéditions derrière la moyenne (0 pour un délai déclaré seul). */
  sample: z.number().int().min(0),
});
export type ShippingDelay = z.infer<typeof ShippingDelaySchema>;

/** Le délai en heures, en jours pour l'écran : arrondi au-dessus, 1 au moins. */
const enJours = (heures: number): number => Math.max(1, Math.ceil(heures / 24));

/**
 * RD-2 — **la règle**, en un seul endroit : mesuré dès 3 expéditions, sinon
 * déclaré, sinon `null` (« pas encore connu »).
 */
export function delaiAnnonce(s: {
  readonly averageShippingDelay: number | null;
  readonly shippingDelaySample: number;
  readonly declaredShippingDays: number | null;
}): ShippingDelay | null {
  if (s.averageShippingDelay !== null && s.shippingDelaySample >= SHIPPING_DELAY_MIN_SAMPLE) {
    return {
      hours: s.averageShippingDelay,
      days: enJours(s.averageShippingDelay),
      source: 'measured',
      sample: s.shippingDelaySample,
    };
  }
  if (s.declaredShippingDays !== null) {
    return {
      hours: s.declaredShippingDays * 24,
      days: s.declaredShippingDays,
      source: 'declared',
      sample: s.shippingDelaySample,
    };
  }
  return null;
}

/** Madagascar : UTC+3, sans heure d'été. */
const DECALAGE_MG_MS = 3 * 60 * 60 * 1000;

/**
 * RD-3 — « Livré vers le … » : aujourd'hui (à Madagascar) + préparation +
 * transport, en jours calendaires. Rend `AAAA-MM-JJ`.
 */
export function livreVers(maintenant: Date, joursPreparation: number, joursTransport: number) {
  const mg = new Date(maintenant.getTime() + DECALAGE_MG_MS);
  const jour = new Date(
    Date.UTC(
      mg.getUTCFullYear(),
      mg.getUTCMonth(),
      mg.getUTCDate() + joursPreparation + joursTransport,
    ),
  );
  return jour.toISOString().slice(0, 10);
}

/** Une date calendaire `AAAA-MM-JJ`. */
export const dateCalendaire = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** `PUT /moi/boutique/delai` — `null` retire le délai déclaré. */
export const DeclaredShippingDelaySchema = z.object({
  days: z.number().int().min(1).max(DECLARED_SHIPPING_DAYS_MAX).nullable(),
});
export type DeclaredShippingDelay = z.infer<typeof DeclaredShippingDelaySchema>;

export const PATHS = {
  tarifs: '/boutique/tarifs-livraison',
  frais: '/livraison/frais',
  delaiDeclare: '/moi/boutique/delai',
} as const;
