/**
 * L'alerte de seuil — F1.6 (RS-7, D3, D4)
 *
 * Appelée par le travail `alertes-stock`, jamais par une vente : une vente
 * n'attend pas une notification. Une alerte par FRANCHISSEMENT : la marque
 * `variant.low_stock_alerted_at` est posée avec la notification, dans la même
 * transaction, et levée quand le disponible repasse au-dessus du seuil.
 */
import type { PrismaClient } from '../../genere/prisma/client.js';

/** Ce qu'un balayage a fait — pour le journal du travail et les tests. */
export interface BilanAlertes {
  /** Variantes repassées au-dessus du seuil : marque levée. */
  readonly rearmees: number;
  /** Notifications écrites. */
  readonly envoyees: number;
}

/**
 * Un balayage : (1) réarme les variantes repassées au-dessus du seuil ;
 * (2) pour chaque variante d'un article en ligne, au seuil ou dessous et non
 * marquée, pose la marque et écrit la notification de la propriétaire.
 */
export async function balayer(
  db: PrismaClient,
  maintenant: Date = new Date(),
): Promise<BilanAlertes> {
  void db;
  void maintenant;
  throw new Error('F1.6 — à écrire avec le backend (#50)');
}
