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
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { cart as contrat, HEADERS, idempotencyKeySchema, order } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { exigerIdentite } from '../../plateforme/auth.js';
import { champsFautifs, erreurs } from '../../plateforme/erreurs.js';
import { Limiteur, REGLES } from '../../plateforme/debit.js';
import { executerUneSeuleFois } from '../../plateforme/idempotence.js';
import type { Stockage } from '../../plateforme/stockage.js';
import * as annulations from './annulations.js';
import * as bordereau from './bordereau.js';
import * as commandes from './commandes.js';
import * as expeditions from './expeditions.js';
import * as panier from './panier.js';

/** Les routes du domaine. Remplies au fil des fonctionnalités. */
export const routes = [
  { methode: 'GET', chemin: '/panier', quoi: 'Mon panier et son récapitulatif (F3.1, F3.2)' },
  { methode: 'POST', chemin: '/commandes', quoi: 'Commander une boutique du panier (F3.7)' },
  { methode: 'GET', chemin: '/commandes', quoi: 'Mes commandes (F3.7)' },
  { methode: 'GET', chemin: '/commandes/:id', quoi: 'Ma commande (F3.7)' },
  { methode: 'POST', chemin: '/commandes/:id/annuler', quoi: 'Annuler ma commande (F3.8)' },
  { methode: 'GET', chemin: '/boutique/commandes', quoi: 'Commandes reçues (F3.9)' },
  { methode: 'GET', chemin: '/boutique/commandes/:id', quoi: 'Une commande reçue (F3.9)' },
  {
    methode: 'POST',
    chemin: '/boutique/commandes/:id/annuler',
    quoi: 'Annuler une commande reçue (F3.9)',
  },
  {
    methode: 'POST',
    chemin: '/boutique/commandes/:id/statut',
    quoi: 'Déclarer l’étape suivante de la livraison (F5.2)',
  },
  { methode: 'POST', chemin: '/commandes/:id/recue', quoi: 'J’ai reçu mon colis (F5.2)' },
  {
    methode: 'GET',
    chemin: '/boutique/commandes/:id/bordereau',
    quoi: 'Le bordereau de préparation (F5.1)',
  },
] as const;

function lireCle(req: FastifyRequest): string {
  const brut = req.headers[HEADERS.idempotency.toLowerCase()];
  const parse = idempotencyKeySchema.safeParse(typeof brut === 'string' ? brut : undefined);
  if (!parse.success) throw erreurs.cleIdempotenceManquante();
  return parse.data;
}

export function enregistrerRoutesCommande(
  app: FastifyInstance,
  db: PrismaClient,
  stockage: Stockage,
  limiteur: Limiteur = new Limiteur(),
): void {
  const langue = (req: FastifyRequest) => req.contexte?.language ?? 'fr';

  app.get(contrat.PATHS.panier, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const q = contrat.CartQuerySchema.safeParse(req.query);
    if (!q.success) throw erreurs.requeteInvalide(champsFautifs(q.error.issues));
    return reply
      .code(200)
      .send(await panier.lire(db, stockage, identite.userId, q.data, langue(req)));
  });

  // ── F3.7 — la commande ─────────────────────────────────────────────────

  app.post(order.PATHS.commandes, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const verdict = await limiteur.verifier(`commande:${identite.userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const r = await executerUneSeuleFois(
      db,
      {
        cle: lireCle(req),
        methode: 'POST',
        chemin: order.PATHS.commandes,
        corps: req.body,
        utilisateurId: identite.userId,
      },
      async () => {
        const saisie = order.OrderCreateSchema.safeParse(req.body);
        if (!saisie.success) throw erreurs.requeteInvalide(champsFautifs(saisie.error.issues));
        const { creee, commande } = await commandes.creer(
          db,
          stockage,
          identite.userId,
          saisie.data,
          langue(req),
        );
        return { status: creee ? 201 : 200, corps: commande };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  app.get(order.PATHS.commandes, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await commandes.lister(db, stockage, identite.userId));
  });

  app.get('/commandes/:id', async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id } = req.params as { id: string };
    return reply.code(200).send(await commandes.lire(db, stockage, identite.userId, id));
  });

  // ── F3.8 — l'acheteuse annule ──────────────────────────────────────────

  app.post('/commandes/:id/annuler', async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id } = req.params as { id: string };
    const verdict = await limiteur.verifier(`commande:${identite.userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const r = await executerUneSeuleFois(
      db,
      {
        cle: lireCle(req),
        methode: 'POST',
        chemin: order.PATHS.annuler(id),
        corps: req.body ?? null,
        utilisateurId: identite.userId,
      },
      async () => {
        const saisie = order.OrderCancelSchema.safeParse(req.body ?? {});
        if (!saisie.success) throw erreurs.requeteInvalide(champsFautifs(saisie.error.issues));
        return {
          status: 200,
          corps: await annulations.annulerParAcheteuse(
            db,
            stockage,
            identite.userId,
            id,
            saisie.data,
          ),
        };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  // ── F3.9 — la boutique ─────────────────────────────────────────────────

  app.get(order.PATHS.boutique, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await annulations.listerBoutique(db, stockage, identite.userId));
  });

  app.get('/boutique/commandes/:id', async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id } = req.params as { id: string };
    return reply.code(200).send(await annulations.lireBoutique(db, stockage, identite.userId, id));
  });

  app.post('/boutique/commandes/:id/annuler', async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id } = req.params as { id: string };
    const verdict = await limiteur.verifier(`commande:${identite.userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const r = await executerUneSeuleFois(
      db,
      {
        cle: lireCle(req),
        methode: 'POST',
        chemin: order.PATHS.boutiqueAnnuler(id),
        corps: req.body ?? null,
        utilisateurId: identite.userId,
      },
      async () => {
        const saisie = order.ShopOrderCancelSchema.safeParse(req.body ?? {});
        if (!saisie.success) throw erreurs.requeteInvalide(champsFautifs(saisie.error.issues));
        return {
          status: 200,
          corps: await annulations.annulerParBoutique(
            db,
            stockage,
            identite.userId,
            id,
            saisie.data,
          ),
        };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  // ── F5.2 — la livraison ────────────────────────────────────────────────

  app.post('/boutique/commandes/:id/statut', async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id } = req.params as { id: string };
    const verdict = await limiteur.verifier(`commande:${identite.userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const r = await executerUneSeuleFois(
      db,
      {
        cle: lireCle(req),
        methode: 'POST',
        chemin: order.PATHS.boutiqueStatut(id),
        corps: req.body ?? null,
        utilisateurId: identite.userId,
      },
      async () => {
        const saisie = order.ShopOrderAdvanceSchema.safeParse(req.body ?? {});
        if (!saisie.success) throw erreurs.requeteInvalide(champsFautifs(saisie.error.issues));
        return {
          status: 200,
          corps: await expeditions.avancerParBoutique(
            db,
            stockage,
            identite.userId,
            id,
            saisie.data,
          ),
        };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  app.post('/commandes/:id/recue', async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id } = req.params as { id: string };
    const verdict = await limiteur.verifier(`commande:${identite.userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const r = await executerUneSeuleFois(
      db,
      {
        cle: lireCle(req),
        methode: 'POST',
        chemin: order.PATHS.recue(id),
        corps: req.body ?? null,
        utilisateurId: identite.userId,
      },
      async () => ({
        status: 200,
        corps: await expeditions.confirmerReception(db, stockage, identite.userId, id),
      }),
    );
    return reply.code(r.status).send(r.corps);
  });

  // ── F5.1 — le bordereau ────────────────────────────────────────────────

  app.get('/boutique/commandes/:id/bordereau', async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id } = req.params as { id: string };
    // RBo-4 — une adresse personnelle : jamais en cache, ni chez un relais.
    return reply
      .code(200)
      .header('Cache-Control', 'no-store')
      .send(await bordereau.lireBordereau(db, identite.userId, id));
  });
}
