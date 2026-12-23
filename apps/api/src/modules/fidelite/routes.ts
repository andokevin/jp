/**
 * Fidelite — déclaration des routes
 *
 * Validation Zod depuis `@jp/contracts`. **Aucune logique métier ici** :
 * une route lit la requête, appelle le service, met en forme la réponse.
 *
 * V2-3 — suivre une boutique. Les écritures sont des états CIBLES (suivre,
 * ne plus suivre, couper les promotions) : rejouer ne change rien, d'où
 * aucune clé d'idempotence (D5 du catalogue). La liste des abonnées d'une
 * boutique est une route `/boutique/*` : elle vit dans le catalogue.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  follow as contrat,
  loyalty as contratFidelite,
  paginationSchema,
  referral as contratParrainage,
} from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { exigerIdentite } from '../../plateforme/auth.js';
import type { Limiteur } from '../../plateforme/debit.js';
import { REGLES } from '../../plateforme/debit.js';
import { champsFautifs, erreurs } from '../../plateforme/erreurs.js';
import { abonnements } from './abonnements.js';
import { parrainage } from './parrainage.js';
import { rang } from './rang.js';

/** Les routes du domaine. */
export const routes = [
  { methode: 'GET', chemin: contrat.PATHS.abonnements, quoi: 'Mes abonnements (F7.15)' },
  { methode: 'GET', chemin: contrat.PATHS.abonnement(), quoi: 'Mon abonnement à une boutique' },
  { methode: 'PUT', chemin: contrat.PATHS.abonnement(), quoi: 'Suivre une boutique (F7.1)' },
  {
    methode: 'DELETE',
    chemin: contrat.PATHS.abonnement(),
    quoi: 'Ne plus suivre une boutique (F7.1)',
  },
  {
    methode: 'PATCH',
    chemin: contrat.PATHS.abonnement(),
    quoi: 'Couper les promotions d’une boutique (R-Q6)',
  },
  { methode: 'GET', chemin: contratParrainage.PATHS.parrainage, quoi: 'Mon parrainage (F7.12)' },
  {
    methode: 'GET',
    chemin: contratFidelite.PATHS.monPalier(),
    quoi: 'Mon palier chez une boutique (F7.19)',
  },
  { methode: 'POST', chemin: contratParrainage.PATHS.filleul, quoi: 'J’ai un code (F7.12)' },
] as const;

const refDe = (req: FastifyRequest) => (req.params as { ref: string }).ref;

async function exigerDebit(limiteur: Limiteur, cle: string) {
  const verdict = await limiteur.verifier(cle, REGLES.ecriture);
  if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
}

function curseurDe(req: FastifyRequest): string | undefined {
  const parse = paginationSchema.safeParse(req.query);
  return parse.success ? (parse.data.curseur ?? undefined) : undefined;
}

export function enregistrerRoutesFidelite(
  app: FastifyInstance,
  db: PrismaClient,
  limiteur: Limiteur,
) {
  app.get(contrat.PATHS.abonnements, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await abonnements.lister(db, identite.userId, curseurDe(req)));
  });

  app.get(contrat.PATHS.abonnement(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await abonnements.etat(db, identite.userId, refDe(req)));
  });

  app.put(contrat.PATHS.abonnement(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    await exigerDebit(limiteur, `abonnements:${identite.userId}`);
    return reply.code(200).send(await abonnements.suivre(db, identite.userId, refDe(req)));
  });

  app.delete(contrat.PATHS.abonnement(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    await exigerDebit(limiteur, `abonnements:${identite.userId}`);
    return reply.code(200).send(await abonnements.nePlusSuivre(db, identite.userId, refDe(req)));
  });

  app.patch(contrat.PATHS.abonnement(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    await exigerDebit(limiteur, `abonnements:${identite.userId}`);
    const parse = contrat.FollowPrefsSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply
      .code(200)
      .send(await abonnements.regler(db, identite.userId, refDe(req), parse.data));
  });

  // ── V2-9 — le parrainage (F7.12) ────────────────────────────────────────

  app.get(contratParrainage.PATHS.parrainage, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply
      .code(200)
      .header('cache-control', 'private, no-store')
      .send(await parrainage.lire(db, identite.userId));
  });

  app.post(contratParrainage.PATHS.filleul, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    await exigerDebit(limiteur, `parrainage:${identite.userId}`);
    const parse = contratParrainage.ReferralJoinSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply.code(201).send(await parrainage.rejoindre(db, identite.userId, parse.data));
  });

  // ── V2-11 — mon palier chez une boutique (F7.19) ─────────────────────────

  app.get(contratFidelite.PATHS.monPalier(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply
      .code(200)
      .header('cache-control', 'private, no-store')
      .send(await rang.monPalier(db, identite.userId, refDe(req)));
  });
}
