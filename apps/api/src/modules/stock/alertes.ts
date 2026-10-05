/**
 * L'alerte de seuil — F1.6 (RS-7, D3, D4, D6)
 *
 * Appelée par le travail `alertes-stock`, jamais par une vente : une vente
 * n'attend pas une notification. Une alerte par FRANCHISSEMENT : la marque
 * `variant.low_stock_alerted_at` est posée avec la notification, dans la même
 * transaction, et levée quand le disponible repasse au-dessus du seuil.
 */
import { article } from '@jp/contracts';
import { translate, type Language } from '@jp/i18n';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { service as notification } from '../notification/index.js';

/** Ce qu'un balayage a fait — pour le journal du travail et les tests. */
export interface BilanAlertes {
  /** Variantes repassées au-dessus du seuil : marque levée. */
  readonly rearmees: number;
  /** Notifications écrites. */
  readonly envoyees: number;
}

/** Une variante au seuil ou dessous, non marquée, d'un article en ligne. */
interface Candidate {
  readonly id: string;
  readonly article_id: string;
  readonly name: string;
  readonly taille: string;
  readonly couleur: string;
  readonly disponible: number;
  readonly user_id: string;
  readonly language: Language;
}

/** Un lot par requête : un balayage ne tient jamais des milliers de lignes en mémoire. */
const LOT = 200;

/** « Robe wax · M · Bleu », ou le nom seul pour un article sans taille ni couleur. */
export function libelleAlerte(nom: string, taille: string, couleur: string): string {
  const v = article.libelleVariante(taille, couleur);
  return v === '—' ? nom : `${nom} · ${v}`;
}

/**
 * Un balayage : (1) réarme les variantes repassées au-dessus du seuil (ou
 * archivées) ; (2) pour chaque variante d'un article en ligne, au seuil ou
 * dessous et non marquée, pose la marque et écrit la notification de la
 * propriétaire, dans la même transaction. La marque est posée par un
 * `UPDATE … WHERE low_stock_alerted_at IS NULL` : un balayage concurrent ou
 * rejoué ne trouve plus la ligne, et n'écrit rien.
 */
export async function balayer(
  db: PrismaClient,
  maintenant: Date = new Date(),
): Promise<BilanAlertes> {
  const rearmees = await db.$executeRaw`
    UPDATE variant SET low_stock_alerted_at = NULL
     WHERE low_stock_alerted_at IS NOT NULL
       AND (archived_at IS NOT NULL OR stock_quantity - reserved_quantity > alert_threshold)`;

  let envoyees = 0;
  let apres = '00000000-0000-0000-0000-000000000000';
  for (;;) {
    // D4 — l'expression et le prédicat de `variant_a_alerter_idx`.
    const lot = await db.$queryRaw<Candidate[]>`
      SELECT v.id, a.id AS article_id, a.name, v.taille, v.couleur,
             (v.stock_quantity - v.reserved_quantity) AS disponible,
             s.user_id, u.language
        FROM variant v
        JOIN article a ON a.id = v.article_id
        JOIN shop s ON s.id = a.shop_id
        JOIN app_user u ON u.id = s.user_id
       WHERE v.archived_at IS NULL AND v.low_stock_alerted_at IS NULL
         AND v.stock_quantity - v.reserved_quantity - v.alert_threshold <= 0
         AND a.status IN ('online', 'sold_out') AND a.deleted_at IS NULL
         AND s.deleted_at IS NULL
         AND v.id > ${apres}::uuid
       ORDER BY v.id
       LIMIT ${LOT}`;
    for (const c of lot) {
      const ecrite = await db.$transaction(async (tx) => {
        const marquee = await tx.$executeRaw`
          UPDATE variant SET low_stock_alerted_at = ${maintenant}
           WHERE id = ${c.id}::uuid AND low_stock_alerted_at IS NULL
             AND stock_quantity - reserved_quantity - alert_threshold <= 0`;
        if (marquee === 0) return false;
        const quoi = libelleAlerte(c.name, c.taille, c.couleur);
        const rupture = c.disponible <= 0;
        await notification.notifier(tx, {
          destinataireId: c.user_id,
          type: rupture ? 'stock.rupture' : 'stock.seuil',
          titre: rupture
            ? translate('stock.alert_out', c.language, { article: quoi })
            : translate('stock.alert_low', c.language, {
                article: quoi,
                available: c.disponible,
              }),
          corps: translate('stock.alert_body', c.language),
          donnees: { variantId: c.id, articleId: c.article_id, available: c.disponible },
        });
        return true;
      });
      if (ecrite) envoyees += 1;
    }
    const dernier = lot[lot.length - 1];
    if (lot.length < LOT || !dernier) break;
    apres = dernier.id;
  }
  return { rearmees, envoyees };
}
