/**
 * Contrat — le compte : désactivation et suppression (F0.11)
 *
 * Spec : `docs/specs/F0.11-suppression-compte.md` §6 ; champs attendus par les
 * écrans : `docs/design/F0.11-suppression.md` §2. Clés JSON en français,
 * identifiants de schéma en anglais — la convention du dépôt.
 */
import { z } from 'zod';

/**
 * Trois états visibles par la personne. « Suppression programmée » n'est pas un
 * quatrième : c'est `deactivated` avec une date *(spec §2)*.
 */
export const ACCOUNT_STATUSES = ['active', 'deactivated', 'suspended'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

/** Le délai entre la demande et l'anonymisation *(spec §1)*. */
export const DELETION_DELAY_DAYS = 30;

export const BLOCKER_CODES = ['COMMANDE_EN_COURS_ACHAT', 'COMMANDE_EN_COURS_VENTE'] as const;
export type BlockerCode = (typeof BLOCKER_CODES)[number];

export const BlockerSchema = z.object({
  code: z.enum(BLOCKER_CODES),
  nombre: z.number().int().positive(),
  /** Seulement pour l'achat, et seulement si `nombre = 1` : le lien ouvre la commande. */
  commandeId: z.string().min(1).nullable(),
});
export type Blocker = z.infer<typeof BlockerSchema>;

export const AccountStatusResponseSchema = z.object({
  statut: z.enum(ACCOUNT_STATUSES),
  /** Non nul ⇒ `statut` vaut `deactivated` ou `suspended` (contrainte en base). */
  suppressionPrevueLe: z.string().datetime().nullable(),
  /** L'échéance est passée mais un blocage l'a reportée (spec §3, second contrôle). */
  suppressionReportee: z.boolean(),
  consequences: z.object({
    /** En Ariary, entier. */
    cagnotte: z.number().int().nonnegative(),
    commandesPassees: z.number().int().nonnegative(),
    avis: z.number().int().nonnegative(),
    boutique: z.boolean(),
  }),
  blocages: z.array(BlockerSchema),
});
export type AccountStatusResponse = z.infer<typeof AccountStatusResponseSchema>;

/** Les mots de confirmation acceptés, un par langue d'écran. */
export const CONFIRMATION_WORDS = ['SUPPRIMER', 'FAFAO'] as const;

/**
 * Casse ignorée, espaces retirés : « supprimer » et « SUPPRIMER » se valent.
 * Écrite UNE fois, ici : le client désactive le bouton avec la même règle que
 * le serveur applique — deux règles finiraient par diverger.
 */
export function normaliserConfirmation(saisie: string): string {
  return saisie.replace(/\s+/g, '').toUpperCase();
}

export function confirmationValide(saisie: string): boolean {
  return (CONFIRMATION_WORDS as readonly string[]).includes(normaliserConfirmation(saisie));
}

export const DeletionRequestSchema = z.object({ confirmation: z.string().max(40) });
export type DeletionRequest = z.infer<typeof DeletionRequestSchema>;

/** La réponse 409 : les mêmes blocages, pour que l'écran n'ait pas à refaire un GET. */
export const DeletionBlockedSchema = z.object({ blocages: z.array(BlockerSchema).min(1) });

export const PATHS = {
  compte: '/moi/compte',
  desactivation: '/moi/desactivation',
  reactivation: '/moi/reactivation',
  suppression: '/moi/suppression',
} as const;
