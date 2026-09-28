/**
 * Le blocage d'un utilisateur — F0.12
 *
 * Spec : `docs/specs/F0.12-blocage.md`. Stocké dans un sens (qui l'a posé),
 * appliqué dans les deux (RB-1).
 *
 * ⛔ **RB-2 — jamais appelé par un module commercial.** `commande`,
 * `paiement`, `sequestre`, `livraison` et `litige` n'importent pas ceci : un
 * blocage ne doit pas servir à fuir une obligation. `blocage-routes.test.ts`
 * le vérifie sur les sources.
 */
import type { block, Page } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { erreurs as erreursPlateforme } from '../../plateforme/erreurs.js';
import { depuisCurseur, enPage } from '../../plateforme/pagination.js';

export const blocages = {
  /**
   * Pose le blocage, ou rend celui qui existe déjà — SANS le redater (RB-6).
   *
   * `createMany({ skipDuplicates })` et non `upsert` : c'est un
   * `INSERT … ON CONFLICT DO NOTHING`, sans `UPDATE` — que le rôle applicatif
   * n'a d'ailleurs plus sur cette table (D5). La relecture qui suit donne la
   * date d'origine dans les deux cas.
   */
  async bloquer(
    db: PrismaClient,
    blockerId: string,
    blockedId: string,
  ): Promise<block.BlockResponse> {
    if (blockerId === blockedId) throw erreursPlateforme.requeteInvalide({ userId: 'soi-même' });
    const cible = await db.user.findUnique({ where: { id: blockedId }, select: { status: true } });
    // Inexistant et supprimé : la même réponse (RB-5). Distinguer dirait
    // qu'un identifiant a existé.
    if (!cible || cible.status === 'deleted') throw erreursPlateforme.introuvable();

    // Deux tours au plus : un `DELETE` de la même paire (autre appareil) peut
    // passer entre l'insertion et la relecture. Le second tour repose le
    // blocage — c'est le dernier geste reçu, un `PUT`, qui l'emporte.
    for (let tour = 0; tour < 2; tour += 1) {
      await db.userBlock.createMany({ data: [{ blockerId, blockedId }], skipDuplicates: true });
      const ligne = await db.userBlock.findUnique({
        where: { blockerId_blockedId: { blockerId, blockedId } },
        select: { createdAt: true },
      });
      if (ligne) return { userId: blockedId, blockedAt: ligne.createdAt.getTime() };
    }
    throw erreursPlateforme.conflit();
  },

  /** Retire le blocage. Rien à retirer n'est pas une erreur (RB-6). */
  async debloquer(db: PrismaClient, blockerId: string, blockedId: string): Promise<void> {
    await db.userBlock.deleteMany({ where: { blockerId, blockedId } });
  },

  /**
   * Les blocages POSÉS par `blockerId`, du plus récent au plus ancien (D3).
   * Jamais ceux qu'il a subis (RB-4).
   *
   * Curseur `(t, id)` : la date seule ne suffit pas, deux blocages peuvent
   * tomber dans la même microseconde (un script, un double appui) ; l'id les
   * départage et rend l'ordre total, donc la pagination sans doublon ni trou.
   */
  async lister(
    db: PrismaClient,
    blockerId: string,
    pagination: { readonly curseur?: string | undefined; readonly taille: number },
  ): Promise<Page<block.BlockedUser>> {
    const apres = lirePosition(depuisCurseur(pagination.curseur));
    const lignes = await db.userBlock.findMany({
      where: {
        blockerId,
        ...(apres
          ? {
              OR: [
                { createdAt: { lt: apres.t } },
                { createdAt: apres.t, blockedId: { lt: apres.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { blockedId: 'desc' }],
      // Un de plus que demandé : c'est lui qui dit s'il existe une suite.
      take: pagination.taille + 1,
      select: {
        blockedId: true,
        createdAt: true,
        blocked: { select: { firstName: true, status: true } },
      },
    });
    const page = enPage(lignes, pagination.taille, (l) => ({
      t: l.createdAt.getTime(),
      id: l.blockedId,
    }));
    return {
      elements: page.elements.map((l) => {
        const supprime = l.blocked.status === 'deleted';
        return {
          userId: l.blockedId,
          // La base garantit déjà `first_name IS NULL` pour un supprimé
          // (`app_user_supprime_anonyme`, F0.11) ; `deleted` dit à l'écran
          // d'écrire « Compte supprimé » plutôt qu'un blanc (RB-7).
          firstName: l.blocked.firstName,
          deleted: supprime,
          blockedAt: l.createdAt.getTime(),
        };
      }),
      curseurSuivant: page.curseurSuivant,
    };
  },

  /**
   * D2 — l'un des deux a-t-il bloqué l'autre ? Une requête, servie par la clé
   * primaire dans les deux sens. La porte des futurs commentaires, questions
   * et chat de direct.
   */
  async relation(db: PrismaClient, a: string, b: string): Promise<boolean> {
    if (a === b) return false;
    const n = await db.userBlock.count({
      where: {
        OR: [
          { blockerId: a, blockedId: b },
          { blockerId: b, blockedId: a },
        ],
      },
    });
    return n > 0;
  },

  /**
   * D2 — tous ceux que `userId` ne doit plus voir, et qui ne doivent plus le
   * voir : bloqués PAR lui ou l'ayant bloqué. Pour une clause `NOT IN` des
   * listes à venir (fil, abonnés).
   */
  async exclus(db: PrismaClient, userId: string): Promise<ReadonlySet<string>> {
    const lignes = await db.userBlock.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    });
    return new Set(lignes.map((l) => (l.blockerId === userId ? l.blockedId : l.blockerId)));
  },
};

/** Un curseur illisible ou trafiqué rend la première page, pas une erreur. */
function lirePosition(
  brut: Record<string, string | number> | null,
): { readonly t: Date; readonly id: string } | null {
  if (!brut) return null;
  const { t, id } = brut;
  if (typeof t !== 'number' || !Number.isFinite(t) || typeof id !== 'string') return null;
  return { t: new Date(t), id };
}
