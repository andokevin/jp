/**
 * Contrat — le carnet d'adresses de livraison (F3.3)
 *
 * Spec : docs/specs/F3.3-adresses.md. **Par quartier et repères, jamais par
 * code postal** (RD-1, R-L2). Les bornes sont ici et non dans l'API : le
 * formulaire les applique à la frappe, le serveur les applique à la
 * réception, la base (`CHECK`) les applique à l'écriture — trois fois la même
 * règle, écrite une seule fois pour les deux premières.
 */
import { z } from 'zod';

import { normaliserTelephone, phoneInput } from './phone.js';

/** RD-2 — un carnet, pas un annuaire. */
export const ADDRESS_MAX = 10;

/** Les noms proposés en puces ; « Autre » ouvre un nom libre (design §2). */
export const LIBELLES_SUGGERES = ['Maison', 'Travail'] as const;

/** RD-1 — les bornes, en caractères, identiques aux `CHECK` de la base. */
export const BORNES_ADRESSE = {
  label: { min: 1, max: 30 },
  neighborhood: { min: 2, max: 80 },
  landmarks: { min: 0, max: 300 },
} as const;

/**
 * Revue — la longueur en CARACTÈRES, comme `char_length` en base : `.length`
 * compte des unités UTF-16, et « 🏠 » en vaudrait deux — un quartier d'un
 * seul caractère passerait ici pour être refusé par le `CHECK` (500).
 */
export const longueur = (s: string): number => [...s].length;

const texte = (b: { readonly min: number; readonly max: number }) =>
  z
    .string()
    .max(b.max * 2)
    .trim()
    .refine((s) => longueur(s) >= b.min && longueur(s) <= b.max, {
      message: `Entre ${b.min} et ${b.max} caractères.`,
    });

/**
 * Des repères vides valent « pas de repères » : `''` et `null` disent la même
 * chose, la base ne garde que `null`.
 */
const reperes = texte(BORNES_ADRESSE.landmarks).transform((s) => (s === '' ? null : s));

/** `POST /moi/adresses`. Strict : un `postalCode` envoyé est un 400, pas un champ ignoré. */
export const AddressInputSchema = z
  .object({
    label: texte(BORNES_ADRESSE.label),
    neighborhood: texte(BORNES_ADRESSE.neighborhood),
    landmarks: reperes.optional(),
    recipientPhone: phoneInput.optional(),
  })
  .strict();
export type AddressInput = z.input<typeof AddressInputSchema>;
export type AddressInputParsed = z.output<typeof AddressInputSchema>;

/**
 * `PATCH /moi/adresses/:id` : les champs à changer, au moins un. `null`
 * efface les repères ou le numéro ; le nom et le quartier ne s'effacent pas.
 */
export const AddressPatchSchema = z
  .object({
    label: texte(BORNES_ADRESSE.label),
    neighborhood: texte(BORNES_ADRESSE.neighborhood),
    landmarks: reperes.nullable(),
    recipientPhone: phoneInput.nullable(),
  })
  .partial()
  .strict()
  .refine((p) => Object.keys(p).length > 0, { message: 'Au moins un champ à modifier.' });
export type AddressPatch = z.input<typeof AddressPatchSchema>;
export type AddressPatchParsed = z.output<typeof AddressPatchSchema>;

export const AddressSchema = z.object({
  id: z.uuid(),
  label: z.string(),
  neighborhood: z.string(),
  landmarks: z.string().nullable(),
  recipientPhone: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type Address = z.infer<typeof AddressSchema>;

/** `GET /moi/adresses` : les vivantes, les plus récentes d'abord ; `max` pour le compteur. */
export const AddressBookSchema = z.object({
  items: z.array(AddressSchema),
  max: z.number().int().positive(),
});
export type AddressBook = z.infer<typeof AddressBookSchema>;

export const PATHS = {
  adresses: '/moi/adresses',
  adresse: (id: string) => `/moi/adresses/${id}`,
} as const;

// ── Le formulaire (design §2) ───────────────────────────────────────────────

export type ChampAdresse = 'label' | 'neighborhood' | 'landmarks' | 'recipientPhone';

/** Ce que le formulaire tient : des chaînes brutes, telles que tapées. */
export interface SaisieAdresse {
  readonly label: string;
  readonly neighborhood: string;
  readonly landmarks: string;
  readonly recipientPhone: string;
}

const hors = (s: string, b: { readonly min: number; readonly max: number }) => {
  const n = longueur(s.trim());
  return n < b.min || n > b.max;
};

/**
 * Les champs fautifs d'une saisie, avec les mêmes bornes que le serveur. Un
 * numéro vide est permis (facultatif) ; un numéro tapé doit être un mobile
 * malgache.
 */
export function champsFautifsAdresse(s: SaisieAdresse): readonly ChampAdresse[] {
  const fautes: ChampAdresse[] = [];
  if (hors(s.label, BORNES_ADRESSE.label)) fautes.push('label');
  if (hors(s.neighborhood, BORNES_ADRESSE.neighborhood)) fautes.push('neighborhood');
  if (hors(s.landmarks, BORNES_ADRESSE.landmarks)) fautes.push('landmarks');
  if (s.recipientPhone.trim() !== '' && normaliserTelephone(s.recipientPhone) === null) {
    fautes.push('recipientPhone');
  }
  return fautes;
}

/** Le numéro national groupé pour la lecture : `0341234567` → `034 12 345 67`. */
export function grouperTelephone(national: string): string {
  return /^0\d{9}$/.test(national)
    ? `${national.slice(0, 3)} ${national.slice(3, 5)} ${national.slice(5, 8)} ${national.slice(8)}`
    : national;
}
