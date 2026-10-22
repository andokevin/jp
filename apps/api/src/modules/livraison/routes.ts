/**
 * Livraison — déclaration des routes
 *
 * Validation Zod depuis `@jp/contracts`. **Aucune logique métier ici** :
 * une route lit la requête, appelle le service, met en forme la réponse.
 *
 * F3.3 — le carnet d'adresses : compte requis (défaut de la liste blanche,
 * `plateforme/acces.ts`) ; le titulaire est toujours celui de la requête.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { HEADERS, idempotencyKeySchema, address as contrat, shipping } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { exigerIdentite } from '../../plateforme/auth.js';
import { Limiteur, REGLES } from '../../plateforme/debit.js';
import { champsFautifs, erreurs } from '../../plateforme/erreurs.js';
import { executerUneSeuleFois } from '../../plateforme/idempotence.js';
import { service as catalogue } from '../catalogue/index.js';
import * as adresses from './adresses.js';
import * as zones from './zones.js';

/** Les routes du domaine. Remplies au fil des fonctionnalités. */
export const routes = [
  { methode: 'GET', chemin: '/moi/adresses', quoi: 'Mon carnet d’adresses (F3.3)' },
  { methode: 'POST', chemin: '/moi/adresses', quoi: 'Ajouter une adresse (F3.3)' },
  { methode: 'PATCH', chemin: '/moi/adresses/:id', quoi: 'Modifier une adresse (F3.3)' },
  { methode: 'DELETE', chemin: '/moi/adresses/:id', quoi: 'Supprimer une adresse (F3.3)' },
  { methode: 'GET', chemin: '/boutique/tarifs-livraison', quoi: 'Mes frais de livraison (F3.5)' },
  { methode: 'PUT', chemin: '/boutique/tarifs-livraison', quoi: 'Fixer mes frais (F3.5)' },
  { methode: 'GET', chemin: '/livraison/frais', quoi: 'Les frais pour une adresse (F3.5)' },
] as const;

function lireCle(req: FastifyRequest): string {
  const brut = req.headers[HEADERS.idempotency.toLowerCase()];
  const parse = idempotencyKeySchema.safeParse(typeof brut === 'string' ? brut : undefined);
  if (!parse.success) throw erreurs.cleIdempotenceManquante();
  return parse.data;
}

function valider<S extends z.ZodType>(schema: S, corps: unknown): z.output<S> {
  const r = schema.safeParse(corps);
  if (!r.success) throw erreurs.requeteInvalide(champsFautifs(r.error.issues));
  return r.data;
}

export function enregistrerRoutesLivraison(
  app: FastifyInstance,
  db: PrismaClient,
  limiteur: Limiteur = new Limiteur(),
): void {
  const ecrire = async (req: FastifyRequest) => {
    const identite = exigerIdentite(req.identite);
    const verdict = await limiteur.verifier(`adresse:${identite.userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    return identite;
  };

  app.get(contrat.PATHS.adresses, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await adresses.lister(db, identite.userId));
  });

  app.post(contrat.PATHS.adresses, async (req, reply) => {
    const identite = await ecrire(req);
    const r = await executerUneSeuleFois(
      db,
      {
        cle: lireCle(req),
        methode: 'POST',
        chemin: contrat.PATHS.adresses,
        corps: req.body,
        utilisateurId: identite.userId,
      },
      async () => {
        const saisie = valider(contrat.AddressInputSchema, req.body);
        return { status: 201, corps: await adresses.creer(db, identite.userId, saisie) };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  app.patch('/moi/adresses/:id', async (req, reply) => {
    const identite = await ecrire(req);
    const { id } = req.params as { id: string };
    const r = await executerUneSeuleFois(
      db,
      {
        cle: lireCle(req),
        methode: 'PATCH',
        chemin: contrat.PATHS.adresse(id),
        corps: req.body,
        utilisateurId: identite.userId,
      },
      async () => {
        const patch = valider(contrat.AddressPatchSchema, req.body);
        return { status: 200, corps: await adresses.modifier(db, identite.userId, id, patch) };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  // DELETE sans clé d'idempotence : supprimer deux fois ne fait rien de plus
  // (RD-3, rejouable).
  app.delete('/moi/adresses/:id', async (req, reply) => {
    const identite = await ecrire(req);
    const { id } = req.params as { id: string };
    await adresses.supprimer(db, identite.userId, id);
    return reply.code(204).send();
  });

  // ── F3.5 — frais de livraison par zone ─────────────────────────────────

  const langue = (req: FastifyRequest) => req.contexte?.language ?? 'fr';

  app.get(shipping.PATHS.tarifs, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const b = await catalogue.boutique.exiger(db, identite.userId);
    return reply.code(200).send(await zones.tarifs(db, b.id, langue(req)));
  });

  app.put(shipping.PATHS.tarifs, async (req, reply) => {
    const identite = await ecrire(req);
    const b = await catalogue.boutique.exiger(db, identite.userId);
    const r = await executerUneSeuleFois(
      db,
      {
        cle: lireCle(req),
        methode: 'PUT',
        chemin: shipping.PATHS.tarifs,
        corps: req.body,
        utilisateurId: identite.userId,
      },
      async () => {
        const grille = valider(shipping.DeliveryRatesPutSchema, req.body);
        return { status: 200, corps: await zones.fixerTarifs(db, b.id, grille, langue(req)) };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  app.get(shipping.PATHS.frais, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const q = valider(shipping.DeliveryFeeQuerySchema, req.query);
    return reply.code(200).send(await zones.frais(db, identite.userId, q, langue(req)));
  });
}
