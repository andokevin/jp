/**
 * La grille de variantes d'un article — F1.2 (RV-3 à RV-6, D4)
 *
 * La grille reçue REMPLACE la grille en place : chaque case reçoit sa
 * quantité cible (un mouvement par écart), une case neuve crée sa variante
 * (un mouvement d'entrée), une variante absente de la grille est ramenée à
 * zéro puis ARCHIVÉE — jamais supprimée, une commande peut la citer.
 */
import { article as contrat } from '@jp/contracts';
import type { Prisma } from '../../genere/prisma/client.js';
import { service as stock } from '../stock/index.js';

interface VarianteEnPlace {
  readonly id: string;
  readonly taille: string;
  readonly couleur: string;
  readonly archived_at: Date | null;
}

/**
 * Pose `cases` sur l'article `articleId`, dans la transaction de l'appelant.
 * L'appelant a verrouillé l'article et vérifié qu'il est à la boutique de la
 * session ; `cases` a passé `VariantGridSchema` (normalisées, cohérentes).
 *
 * Ordre : toutes les variantes verrouillées par identifiant (D4) → les
 * retirées d'abord, pour qu'une variante réservée arrête tout avant la
 * moindre écriture utile → les cases, réactivées, ajustées ou créées.
 */
export async function fixerGrille(
  tx: Prisma.TransactionClient,
  articleId: string,
  auteurId: string,
  cases: readonly contrat.VariantCell[],
): Promise<void> {
  const enPlace = await tx.$queryRaw<VarianteEnPlace[]>`
    SELECT id, taille, couleur, archived_at FROM variant
     WHERE article_id = ${articleId}::uuid
     ORDER BY id
     FOR UPDATE`;
  const parCle = new Map(enPlace.map((v) => [contrat.cleVariante(v.taille, v.couleur), v]));
  const voulues = new Set(cases.map((c) => contrat.cleVariante(c.size, c.color)));
  const reference = `article:${articleId}`;

  // RV-6 — une variante absente de la grille : stock à zéro (un mouvement),
  // puis archivée. `ajuster` refuse si elle est réservée (RV-4).
  for (const v of enPlace) {
    if (v.archived_at !== null || voulues.has(contrat.cleVariante(v.taille, v.couleur))) continue;
    await stock.ajuster(tx, v.id, 0, auteurId, reference);
    await tx.variant.update({ where: { id: v.id }, data: { archivedAt: new Date() } });
  }

  for (const c of cases) {
    const v = parCle.get(contrat.cleVariante(c.size, c.color));
    if (!v) {
      const neuve = await tx.variant.create({
        data: { articleId, taille: c.size, couleur: c.color },
        select: { id: true },
      });
      await stock.entree(tx, neuve.id, c.quantity, auteurId, reference);
      continue;
    }
    // RV-6 — remise dans la grille : la même variante, son historique suit.
    if (v.archived_at !== null) {
      await tx.variant.update({ where: { id: v.id }, data: { archivedAt: null } });
    }
    await stock.ajuster(tx, v.id, c.quantity, auteurId, reference);
  }
}
