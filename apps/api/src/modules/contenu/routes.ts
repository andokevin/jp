/**
 * Contenu — déclaration des routes
 *
 * Validation Zod depuis `@jp/contracts`. **Aucune logique métier ici** :
 * une route lit la requête, appelle le service, met en forme la réponse.
 */
import type { FastifyInstance } from 'fastify';
import { feed as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { exigerIdentite } from '../../plateforme/auth.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { fil } from './fil.js';

/** Les routes du domaine. Remplies au fil des fonctionnalités. */
export const routes = [
  { methode: 'GET', chemin: contrat.PATHS.fil, quoi: 'Le fil « Abonnements » (F7.17)' },
] as const;

export function enregistrerRoutesContenu(
  app: FastifyInstance,
  db: PrismaClient,
  stockage: Stockage,
) {
  // V2-5 — personnel (les boutiques suivies) : jamais en cache partagé.
  app.get(contrat.PATHS.fil, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply
      .code(200)
      .header('cache-control', 'private, no-store')
      .send(await fil(db, stockage, identite.userId));
  });
}
