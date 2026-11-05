/**
 * Direct — déclaration des routes (V2-4a)
 *
 * Validation Zod depuis `@jp/contracts`. **Aucune logique métier ici.**
 *
 * Côté boutique (`/boutique/directs/*`), la boutique est lue DEPUIS LA
 * SESSION, jamais de l'adresse. Les transitions (démarrer, pause, arrêter,
 * l'article à l'écran) sont des états cibles : rejouer ne change rien, d'où
 * aucune clé d'idempotence ; la création, elle, en porte une.
 *
 * Côté public : l'état du direct et le chat se lisent sans compte ; écrire
 * dans le chat en demande un.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { HEADERS, idempotencyKeySchema, live as contrat, paginationSchema } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { PUBLIQUE } from '../../plateforme/acces.js';
import { exigerIdentite } from '../../plateforme/auth.js';
import type { Limiteur } from '../../plateforme/debit.js';
import { REGLES } from '../../plateforme/debit.js';
import { champsFautifs, erreurs } from '../../plateforme/erreurs.js';
import { executerUneSeuleFois } from '../../plateforme/idempotence.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { service as catalogue } from '../catalogue/index.js';
import { service as fidelite } from '../fidelite/index.js';
import { directs } from './directs.js';
import { prestataireFactice, type PrestataireVideo } from './video.js';

export const routes = [
  { methode: 'GET', chemin: contrat.PATHS.directs, quoi: 'Mes directs (F2.1)' },
  { methode: 'POST', chemin: contrat.PATHS.directs, quoi: 'Planifier un direct (F2.1)' },
  { methode: 'GET', chemin: contrat.PATHS.direct(), quoi: 'Le panneau d’un direct (F2.14)' },
  { methode: 'POST', chemin: contrat.PATHS.demarrer(), quoi: 'Démarrer un direct (F2.3)' },
  { methode: 'POST', chemin: contrat.PATHS.pause(), quoi: 'Mettre un direct en pause (F2.13)' },
  { methode: 'POST', chemin: contrat.PATHS.arreter(), quoi: 'Arrêter un direct (F2.3, F2.15)' },
  { methode: 'PUT', chemin: contrat.PATHS.articles(), quoi: 'Les articles préparés (F2.3)' },
  { methode: 'PUT', chemin: contrat.PATHS.aLecran(), quoi: 'L’article à l’écran (F2.4)' },
  { methode: 'PATCH', chemin: contrat.PATHS.moderer(), quoi: 'Masquer un message (F2.11)' },
  { methode: 'GET', chemin: contrat.PATHS.enCours, quoi: 'Les directs en cours' },
  { methode: 'GET', chemin: contrat.PATHS.public(), quoi: 'Un direct, côté acheteuse' },
  { methode: 'GET', chemin: contrat.PATHS.messages(), quoi: 'Le chat d’un direct (F2.10)' },
  { methode: 'POST', chemin: contrat.PATHS.messages(), quoi: 'Écrire dans le chat (F2.10)' },
] as const;

const idDe = (req: FastifyRequest) => (req.params as { id: string }).id;

function lireCle(req: FastifyRequest): string {
  const brut = req.headers[HEADERS.idempotency.toLowerCase()];
  const parse = idempotencyKeySchema.safeParse(typeof brut === 'string' ? brut : undefined);
  if (!parse.success) throw erreurs.cleIdempotenceManquante();
  return parse.data;
}

async function exigerDebit(limiteur: Limiteur, cle: string) {
  const verdict = await limiteur.verifier(cle, REGLES.ecriture);
  if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
}

export function enregistrerRoutesDirect(
  app: FastifyInstance,
  db: PrismaClient,
  limiteur: Limiteur,
  stockage: Stockage,
  video: PrestataireVideo = prestataireFactice,
) {
  const d = directs(video);
  const boutiqueDe = async (req: FastifyRequest) => {
    const identite = exigerIdentite(req.identite);
    const { id } = await catalogue.boutique.exiger(db, identite.userId);
    return { userId: identite.userId, shopId: id };
  };

  // ── La boutique ───────────────────────────────────────────────────────

  app.get(contrat.PATHS.directs, async (req, reply) => {
    const { shopId } = await boutiqueDe(req);
    const p = paginationSchema.safeParse(req.query);
    const curseur = p.success ? (p.data.curseur ?? undefined) : undefined;
    return reply.code(200).send(await d.lister(db, shopId, curseur));
  });

  app.post(contrat.PATHS.directs, async (req, reply) => {
    const cle = lireCle(req);
    const { userId, shopId } = await boutiqueDe(req);
    const r = await executerUneSeuleFois(
      db,
      {
        cle,
        methode: 'POST',
        chemin: contrat.PATHS.directs,
        corps: req.body,
        utilisateurId: userId,
      },
      async () => {
        await exigerDebit(limiteur, `directs:${userId}`);
        const parse = contrat.LiveCreateSchema.safeParse(req.body);
        if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
        return { status: 201, corps: await d.creer(db, stockage, shopId, parse.data) };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  app.get(contrat.PATHS.direct(), async (req, reply) => {
    const { shopId } = await boutiqueDe(req);
    return reply.code(200).send(await d.lire(db, stockage, shopId, idDe(req)));
  });

  app.post(contrat.PATHS.demarrer(), async (req, reply) => {
    const { userId, shopId } = await boutiqueDe(req);
    await exigerDebit(limiteur, `directs:${userId}`);
    const r = await d.demarrer(db, stockage, shopId, idDe(req));
    // F2.2 — au premier démarrage, les abonnées le savent. Un échec ici ne
    // défait pas le direct.
    if (r.premiere) {
      await fidelite.abonnes
        .prevenirDirect(db, shopId, r.fiche.id)
        .catch((e: unknown) => req.log.warn({ err: e }, 'abonnées non prévenues (direct)'));
    }
    return reply.code(200).send(r.fiche);
  });

  app.post(contrat.PATHS.pause(), async (req, reply) => {
    const { userId, shopId } = await boutiqueDe(req);
    await exigerDebit(limiteur, `directs:${userId}`);
    return reply.code(200).send(await d.pause(db, stockage, shopId, idDe(req)));
  });

  app.post(contrat.PATHS.arreter(), async (req, reply) => {
    const { userId, shopId } = await boutiqueDe(req);
    await exigerDebit(limiteur, `directs:${userId}`);
    return reply.code(200).send(await d.arreter(db, stockage, shopId, idDe(req)));
  });

  app.put(contrat.PATHS.articles(), async (req, reply) => {
    const { userId, shopId } = await boutiqueDe(req);
    await exigerDebit(limiteur, `directs:${userId}`);
    const parse = contrat.LiveArticlesSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply.code(200).send(await d.fixerArticles(db, stockage, shopId, idDe(req), parse.data));
  });

  app.put(contrat.PATHS.aLecran(), async (req, reply) => {
    const { shopId } = await boutiqueDe(req);
    // Pas de débit ici : la vendeuse change d'article toutes les minutes.
    const parse = contrat.LiveOnscreenSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply.code(200).send(await d.mettreALecran(db, stockage, shopId, idDe(req), parse.data));
  });

  app.patch(contrat.PATHS.moderer(), async (req, reply) => {
    const { shopId } = await boutiqueDe(req);
    const parse = contrat.LiveMessageModerationSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    const { messageId } = req.params as { messageId: string };
    await d.moderer(db, shopId, idDe(req), messageId, parse.data);
    return reply.code(204).send();
  });

  // ── L'acheteuse ───────────────────────────────────────────────────────

  app.get(contrat.PATHS.enCours, PUBLIQUE, async (_req, reply) => {
    return reply
      .code(200)
      .header('cache-control', 'public, max-age=15')
      .send(await d.enCours(db));
  });

  app.get(contrat.PATHS.public(), PUBLIQUE, async (req, reply) => {
    return reply.code(200).send(await d.public(db, stockage, idDe(req)));
  });

  app.get(contrat.PATHS.messages(), PUBLIQUE, async (req, reply) => {
    const brut = (req.query as { apres?: unknown }).apres;
    const apres = typeof brut === 'string' ? brut : null;
    // La boutique, connectée, voit aussi ses messages masqués (pour les rétablir).
    const lecteur = req.identite?.userId ?? null;
    return reply.code(200).send(await d.messages(db, idDe(req), apres, lecteur));
  });

  app.post(contrat.PATHS.messages(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    await exigerDebit(limiteur, `chat:${identite.userId}`);
    const parse = contrat.LiveMessageCreateSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply.code(201).send(await d.ecrire(db, identite.userId, idDe(req), parse.data));
  });
}
