/**
 * Stock — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 *
 * **Aucune quantité n'est écrite sans son mouvement** (R-A2, F1.1 D6) : c'est
 * la seule façon d'expliquer un écart trois semaines plus tard. Chaque
 * fonction reçoit la transaction de l'appelant — la quantité et son mouvement
 * réussissent ou échouent ensemble.
 */
import { article, type stock as contrat } from '@jp/contracts';
import type { Prisma } from '../../genere/prisma/client.js';
import { ERREURS } from './erreurs.js';
import { apresChangementStock } from './reservations.js';

export const service = {
  /**
   * F1.1 (RA-7) — ajoute `quantite` au stock de la variante et écrit le
   * mouvement d'entrée correspondant. `quantite` nulle : rien n'est écrit,
   * pas même un mouvement de zéro.
   */
  async entree(
    tx: Prisma.TransactionClient,
    variantId: string,
    quantite: number,
    auteurId: string | null,
    motif?: contrat.StockReason,
  ): Promise<void> {
    if (quantite === 0) return;
    if (!Number.isInteger(quantite) || quantite < 0) {
      throw new RangeError(`entrée de stock invalide : ${quantite}`);
    }
    await tx.variant.update({
      where: { id: variantId },
      data: { stockQuantity: { increment: quantite } },
    });
    await tx.stockMovement.create({
      data: {
        variantId,
        type: 'intake',
        quantityDelta: quantite,
        authorId: auteurId,
        ...(motif ? { reference: motif } : {}),
      },
    });
    // Revue F1.10 (RR-6) — des pièces arrivent : la file de la variante est
    // servie dans la même transaction, sinon elle attendrait une expiration.
    await apresChangementStock(tx, variantId);
  },

  /**
   * F1.2 (RV-3, RV-4, D6) — porte le stock de la variante à `cible` et écrit
   * l'écart comme un mouvement d'ajustement — une ENTRÉE pour un réassort
   * (F1.6, RS-3). Rend l'écart (0 : rien n'est écrit). La ligne est
   * verrouillée (`FOR UPDATE`) : le réservé ne bouge pas entre la lecture et
   * l'écriture. Une cible sous le réservé est refusée
   * (`VARIANTE_RESERVEE`) — les `CHECK` le refuseraient aussi, sans dire
   * quelle variante.
   */
  async ajuster(
    tx: Prisma.TransactionClient,
    variantId: string,
    cible: number,
    auteurId: string | null,
    motif: contrat.StockReason = 'correction',
  ): Promise<number> {
    if (!Number.isInteger(cible) || cible < 0) {
      throw new RangeError(`quantité cible invalide : ${cible}`);
    }
    const lignes = await tx.$queryRaw<
      {
        stock_quantity: number;
        reserved_quantity: number;
        taille: string;
        couleur: string;
        name: string;
      }[]
    >`
      SELECT v.stock_quantity, v.reserved_quantity, v.taille, v.couleur, a.name
        FROM variant v JOIN article a ON a.id = v.article_id
       WHERE v.id = ${variantId}::uuid
       FOR UPDATE OF v`;
    const v = lignes[0];
    if (!v) throw new Error(`variante inconnue : ${variantId}`);
    if (cible < v.reserved_quantity) {
      const libelle = article.libelleVariante(v.taille, v.couleur);
      throw ERREURS.VARIANTE_RESERVEE(libelle === '—' ? v.name : libelle, v.reserved_quantity);
    }
    const ecart = cible - v.stock_quantity;
    if (ecart === 0) return 0;
    await tx.variant.update({ where: { id: variantId }, data: { stockQuantity: cible } });
    await tx.stockMovement.create({
      data: {
        variantId,
        type: motif === 'reassort' && ecart > 0 ? 'intake' : 'adjustment',
        quantityDelta: ecart,
        authorId: auteurId,
        reference: motif,
      },
    });
    // Revue F1.10 — plus de pièces : la file est servie ; moins de pièces :
    // la tête qui ne tiendra jamais est annulée (jamais sous le réservé).
    await apresChangementStock(tx, variantId);
    return ecart;
  },
};
