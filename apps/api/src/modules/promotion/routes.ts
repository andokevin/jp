/**
 * Promotion — déclaration des routes
 *
 * Validation Zod depuis `@jp/contracts`. **Aucune logique métier ici** :
 * une route lit la requête, appelle le service, met en forme la réponse.
 *
 * V2-10 — la boutique de la session (`catalogue.boutique.exiger`). Créer est
 * protégé par une clé d'idempotence (deux appuis, une promotion) ; arrêter
 * est un état cible : rejouer ne change rien.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { HEADERS, idempotencyKeySchema, promotion as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { exigerIdentite } from '../../plateforme/auth.js';
import type { Limiteur } from '../../plateforme/debit.js';
import { REGLES } from '../../plateforme/debit.js';
import { champsFautifs, erreurs } from '../../plateforme/erreurs.js';
import { executerUneSeuleFois } from '../../plateforme/idempotence.js';
import { service as catalogue } from '../catalogue/index.js';
import { promotions } from './promotions.js';

/** Les routes du domaine. */
export const routes = [
  { methode: 'GET', chemin: contrat.PATHS.promotions, quoi: 'Mes promotions (F7.22)' },
  { methode: 'POST', chemin: contrat.PATHS.promotions, quoi: 'Lancer une promotion (F7.22)' },
  {
    methode: 'POST',
    chemin: contrat.PATHS.apercu,
    quoi: 'Aperçu d’une promotion : le net (R-U10)',
  },
  { methode: 'GET', chemin: contrat.PATHS.promotion(), quoi: 'Une de mes promotions (F7.22)' },
  { methode: 'POST', chemin: contrat.PATHS.arret(), quoi: 'Arrêter une promotion (R-U11)' },
] as const;

const idDe = (req: FastifyRequest) => (req.params as { id: string }).id;

async function exigerDebit(limiteur: Limiteur, cle: string) {
  const verdict = await limiteur.verifier(cle, REGLES.ecriture);
  if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
}

function lireCle(req: FastifyRequest): string {
  const brut = req.headers[HEADERS.idempotency.toLowerCase()];
  const parse = idempotencyKeySchema.safeParse(typeof brut === 'string' ? brut : undefined);
  if (!parse.success) throw erreurs.cleIdempotenceManquante();
  return parse.data;
}

function saisie(req: FastifyRequest): contrat.PromotionCreate {
  const parse = contrat.PromotionCreateSchema.safeParse(req.body);
  if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
  return parse.data;
}

export function enregistrerRoutesPromotion(
  app: FastifyInstance,
  db: PrismaClient,
  limiteur: Limiteur,
) {
  app.get(contrat.PATHS.promotions, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await catalogue.boutique.exiger(db, identite.userId);
    return reply.code(200).send(await promotions.lister(db, shopId));
  });

  app.post(contrat.PATHS.apercu, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await catalogue.boutique.exiger(db, identite.userId);
    return reply.code(200).send(await promotions.apercu(db, shopId, saisie(req)));
  });

  app.post(contrat.PATHS.promotions, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const cle = lireCle(req);
    const { id: shopId } = await catalogue.boutique.exiger(db, identite.userId);
    const r = await executerUneSeuleFois(
      db,
      {
        cle,
        methode: 'POST',
        chemin: contrat.PATHS.promotions,
        corps: req.body ?? null,
        utilisateurId: identite.userId,
      },
      async () => {
        await exigerDebit(limiteur, `promotions:${identite.userId}`);
        return { status: 201, corps: await promotions.creer(db, shopId, saisie(req)) };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  app.get(contrat.PATHS.promotion(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await catalogue.boutique.exiger(db, identite.userId);
    return reply.code(200).send(await promotions.lire(db, shopId, idDe(req)));
  });

  app.post(contrat.PATHS.arret(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await catalogue.boutique.exiger(db, identite.userId);
    await exigerDebit(limiteur, `promotions:${identite.userId}`);
    return reply.code(200).send(await promotions.arreter(db, shopId, idDe(req)));
  });
}
