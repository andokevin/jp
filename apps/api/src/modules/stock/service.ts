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
import type { Prisma } from '../../genere/prisma/client.js';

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
    reference?: string,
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
        ...(reference ? { reference } : {}),
      },
    });
  },
};
