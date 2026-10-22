/**
 * Commande — déclaration des routes
 *
 * Validation Zod depuis `@jp/contracts`. **Aucune logique métier ici** :
 * une route lit la requête, appelle le service, met en forme la réponse.
 *
 * F3.1 — le panier : compte requis (défaut de la liste blanche,
 * `plateforme/acces.ts`). Retirer une ligne, c'est annuler la réservation
 * (`DELETE /reservations/:id`, F1.10) : pas de route de plus.
 */
import type { FastifyInstance } from 'fastify';
import { cart as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { exigerIdentite } from '../../plateforme/auth.js';
import { champsFautifs, erreurs } from '../../plateforme/erreurs.js';
import type { Stockage } from '../../plateforme/stockage.js';
import * as panier from './panier.js';

/** Les routes du domaine. Remplies au fil des fonctionnalités. */
export const routes = [
  { methode: 'GET', chemin: '/panier', quoi: 'Mon panier et son récapitulatif (F3.1, F3.2)' },
] as const;

export function enregistrerRoutesCommande(
  app: FastifyInstance,
  db: PrismaClient,
  stockage: Stockage,
): void {
  app.get(contrat.PATHS.panier, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const q = contrat.CartQuerySchema.safeParse(req.query);
    if (!q.success) throw erreurs.requeteInvalide(champsFautifs(q.error.issues));
    const langue = req.contexte?.language ?? 'fr';
    return reply.code(200).send(await panier.lire(db, stockage, identite.userId, q.data, langue));
  });
}
