/**
 * Contrat — litige
 *
 * Schémas Zod du domaine. **Le serveur valide avec, les clients infèrent
 * leurs types depuis.** Un changement ici doit casser le typage des
 * clients : c’est la preuve que le contrat est réellement partagé.
 *
 * F6.3 / F6.4 — le signalement d'un problème sur une commande. Spec :
 * docs/specs/F6.3-signalement.md. **Aucun arbitre, aucun argent bloqué**
 * (`DP-05`, `DP-07`) : un fil entre l'acheteuse et la boutique, et un compteur
 * public tant que rien n'est réglé.
 */
import { z } from 'zod';
import { PhotoUrlsSchema } from './article.js';

export const DOMAINE = 'litige' as const;

/** RS-3 — les motifs (univers mode). */
export const DISPUTE_REASONS = [
  'not_received',
  'damaged',
  'not_as_described',
  'wrong_size',
  'other',
] as const;
export type DisputeReason = (typeof DISPUTE_REASONS)[number];

export const DISPUTE_STATUSES = ['open', 'discussing', 'resolved'] as const;
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];

/** RS-1 — les statuts où un colis est parti : on peut signaler. */
export const SIGNALABLE = ['shipped', 'delivered', 'confirmed'] as const;

export const DISPUTE_TEXT_MAX = 1000;
export const DISPUTE_PHOTOS_MAX = 4;

/** F6.4 — une photo envoyée avant son message, par son identifiant. */
export const DisputePhotoSchema = z.object({ id: z.uuid(), urls: PhotoUrlsSchema });
export type DisputePhoto = z.infer<typeof DisputePhotoSchema>;

const photoIds = z.array(z.uuid()).max(DISPUTE_PHOTOS_MAX).default([]);

/** `POST /commandes/:id/signalement` */
export const DisputeOpenSchema = z.object({
  reason: z.enum(DISPUTE_REASONS),
  description: z.string().trim().min(10).max(DISPUTE_TEXT_MAX),
  photoIds,
});
export type DisputeOpen = z.infer<typeof DisputeOpenSchema>;

/** `POST /signalements/:id/messages` — `proposition` : la boutique seulement. */
export const DisputeMessageCreateSchema = z.object({
  text: z.string().trim().min(1).max(DISPUTE_TEXT_MAX),
  photoIds,
  proposition: z.boolean().default(false),
});
export type DisputeMessageCreate = z.infer<typeof DisputeMessageCreateSchema>;

/** Le dossier, **vu par qui le lit** : `mine`, `role`, le nom de l'autre partie. */
export const DisputeSchema = z.object({
  id: z.uuid(),
  orderId: z.uuid(),
  number: z.string().min(1),
  status: z.enum(DISPUTE_STATUSES),
  reason: z.enum(DISPUTE_REASONS),
  role: z.enum(['buyer', 'shop']),
  counterpart: z.object({ name: z.string().nullable() }),
  /** R-T8 — tant que ce n'est pas réglé, ça compte dans la note de la boutique. */
  countsInScore: z.boolean(),
  openedAt: z.iso.datetime({ offset: true }),
  resolvedAt: z.iso.datetime({ offset: true }).nullable(),
  messages: z.array(
    z.object({
      id: z.uuid(),
      mine: z.boolean(),
      kind: z.enum(['message', 'proposition']),
      text: z.string(),
      photos: z.array(PhotoUrlsSchema),
      at: z.iso.datetime({ offset: true }),
    }),
  ),
});
export type Dispute = z.infer<typeof DisputeSchema>;

// ── F6.1 — les avis vérifiés ─────────────────────────────────────────────────

/** RV-2 — comment taille l'article, du point de vue de qui l'a porté. */
export const SIZE_FITS = ['runs_small', 'true_to_size', 'runs_large'] as const;
export type SizeFit = (typeof SIZE_FITS)[number];

export const REVIEW_TEXT_MAX = 1000;

/** `POST /commandes/:id/avis` — la note seule suffit. */
export const ReviewCreateSchema = z.object({
  note: z.number().int().min(1).max(5),
  sizeFit: z.enum(SIZE_FITS).nullable().default(null),
  text: z.string().trim().max(REVIEW_TEXT_MAX).nullable().default(null),
});
export type ReviewCreate = z.infer<typeof ReviewCreateSchema>;

/** L'avis laissé sur une commande, vu par son autrice. */
export const MyReviewSchema = z.object({
  id: z.uuid(),
  orderId: z.uuid(),
  note: z.number().int().min(1).max(5),
  sizeFit: z.enum(SIZE_FITS).nullable(),
  text: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type MyReview = z.infer<typeof MyReviewSchema>;

export const PATHS = {
  avis: (orderId: string) => `/commandes/${encodeURIComponent(orderId)}/avis`,
  photos: '/signalements/photos',
  ouvrir: (orderId: string) => `/commandes/${encodeURIComponent(orderId)}/signalement`,
  messages: (id: string) => `/signalements/${encodeURIComponent(id)}/messages`,
  resoudre: (id: string) => `/signalements/${encodeURIComponent(id)}/resoudre`,
} as const;
