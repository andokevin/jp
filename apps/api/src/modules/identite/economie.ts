/**
 * Le mode économie de données, copié sur le compte — F0.9
 *
 * Spec : `docs/specs/F0.9-economie-donnees.md` RE-6. **L'appareil est la
 * source** : cette valeur ne sert qu'aux autres appareils et aux futures
 * notifications (pas d'image riche dans une notification poussée). Aucune
 * route ne la renvoie vers un téléphone pour qu'il s'y aligne.
 *
 * Même forme que `langue.ts` : une instruction conditionnée au statut, pas
 * d'idempotence stockée, pas de journal.
 */
import type { settings } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { erreurs as erreursPlateforme } from '../../plateforme/erreurs.js';

export const economieCompte = {
  /** La porte du futur module `notification`. */
  async lire(db: PrismaClient, userId: string): Promise<boolean> {
    const u = await db.user.findUnique({
      where: { id: userId },
      select: { economieDonnees: true, status: true },
    });
    if (!u || u.status === 'deleted') throw erreursPlateforme.nonAuthentifie();
    return u.economieDonnees;
  },

  async definir(
    db: PrismaClient,
    userId: string,
    actif: boolean,
  ): Promise<settings.DataSaverResponse> {
    const { count } = await db.user.updateMany({
      where: { id: userId, status: { not: 'deleted' } },
      data: { economieDonnees: actif },
    });
    if (count === 0) throw erreursPlateforme.nonAuthentifie();
    return { actif };
  },
};
