/**
 * Contrat — « Prévenez-moi quand ça revient » (V2-7 : F7.4)
 *
 * Sur une taille épuisée (barrée, jamais cachée : R-A3), l'acheteuse demande
 * une alerte. Au retour en stock, les demandes sont servies **dans l'ordre
 * d'arrivée** et **en proportion de ce qui revient** : 3 pièces rentrées, 3
 * personnes prévenues — pas 50, sinon l'alerte fabrique une déception de
 * masse. Les suivantes le sont si des pièces restent après la fenêtre.
 */
import { z } from 'zod';

export const DOMAINE = 'retour-stock' as const;

/**
 * Après une notification, les prévenues ont ce délai pour réserver avant
 * que la pièce soit proposée aux suivantes (minutes).
 */
export const FENETRE_RETOUR_MIN = 30;
/** Au plus tant d'alertes listées dans « Mes alertes ». */
export const ALERTES_MAX = 50;

/** L'état de l'alerte de la lectrice sur une variante. */
export const RestockAlertStateSchema = z.object({
  active: z.boolean(),
  /** Le rang parmi les demandes en attente (1 = la première prévenue) ; `null` hors attente. */
  position: z.number().int().min(1).nullable(),
  /** Déjà prévenue : la pièce est revenue. */
  notified: z.boolean(),
});
export type RestockAlertState = z.infer<typeof RestockAlertStateSchema>;

/** Une alerte de « Mes alertes ». */
export const RestockAlertSchema = z.object({
  variantId: z.uuid(),
  article: z.object({ id: z.uuid(), name: z.string(), thumb: z.string().nullable() }),
  size: z.string(),
  color: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
  notifiedAt: z.iso.datetime({ offset: true }).nullable(),
  /** Le disponible à l'instant : prévenue et encore là, elle peut réserver. */
  available: z.number().int().min(0),
});
export type RestockAlert = z.infer<typeof RestockAlertSchema>;

export const RestockAlertListSchema = z.object({
  elements: z.array(RestockAlertSchema).max(ALERTES_MAX),
});
export type RestockAlertList = z.infer<typeof RestockAlertListSchema>;

const id = (x: string) => (x === ':id' ? x : encodeURIComponent(x));

export const PATHS = {
  /** `GET` l'état, `PUT` demander, `DELETE` annuler — des états cibles. */
  alerte: (variantId: string = ':id') => `/variantes/${id(variantId)}/alerte`,
  mesAlertes: '/moi/alertes',
} as const;
