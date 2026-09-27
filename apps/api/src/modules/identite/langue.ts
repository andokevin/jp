/**
 * La langue du compte — F0.8
 *
 * Spec : `docs/specs/F0.8-langue.md`. La langue que liront notifications,
 * courriels et factures (RL-4) — **jamais** celle de l'appareil au moment de
 * l'envoi, qu'un travailleur de nuit ne connaît pas.
 *
 * **Pas d'`executerUneSeuleFois`** : poser une valeur est idempotent par
 * nature. **Pas de journal d'audit** : une préférence d'affichage, pas un
 * geste sur le compte.
 */
import type { settings } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { erreurs as erreursPlateforme } from '../../plateforme/erreurs.js';

export const langueCompte = {
  /**
   * La langue du compte, telle qu'en base — `en` compris (un compte
   * d'administration). La porte du futur module `notification`.
   */
  async lire(db: PrismaClient, userId: string): Promise<Language> {
    const u = await db.user.findUnique({
      where: { id: userId },
      select: { language: true, status: true },
    });
    if (!u || u.status === 'deleted') throw erreursPlateforme.nonAuthentifie();
    return u.language;
  },

  /**
   * `PUT /moi/langue`. Une seule instruction, conditionnée au statut : un
   * compte anonymisé dont une session vivait encore n'est pas réécrit
   * (`count = 0` ⇒ 401), sans transaction ni verrou — `UPDATE … WHERE` est
   * atomique.
   */
  async definir(
    db: PrismaClient,
    userId: string,
    langue: settings.AppLanguage,
  ): Promise<settings.LanguageResponse> {
    const { count } = await db.user.updateMany({
      where: { id: userId, status: { not: 'deleted' } },
      data: { language: langue },
    });
    if (count === 0) throw erreursPlateforme.nonAuthentifie();
    return { langue };
  },
};
