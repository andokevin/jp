/**
 * Litige — déclaration des routes
 *
 * Validation Zod depuis `@jp/contracts`. **Aucune logique métier ici** :
 * une route lit la requête, appelle le service, met en forme la réponse.
 */
import { createHash } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { article, dispute as contrat, HEADERS, idempotencyKeySchema } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { exigerIdentite } from '../../plateforme/auth.js';
import { Limiteur, REGLES } from '../../plateforme/debit.js';
import { champsFautifs, erreurs, ErreurMetier } from '../../plateforme/erreurs.js';
import { executerUneSeuleFois } from '../../plateforme/idempotence.js';
import type { Stockage } from '../../plateforme/stockage.js';
import * as avis from './avis.js';
import * as signalements from './signalements.js';

/** Les routes du domaine. Remplies au fil des fonctionnalités. */
export const routes = [
  {
    methode: 'POST',
    chemin: contrat.PATHS.photos,
    quoi: 'Envoyer une photo de signalement (F6.4)',
  },
  {
    methode: 'POST',
    chemin: '/commandes/:id/signalement',
    quoi: 'Signaler un problème sur une commande (F6.3)',
  },
  { methode: 'GET', chemin: '/commandes/:id/signalement', quoi: 'Le signalement (F6.3)' },
  {
    methode: 'POST',
    chemin: '/signalements/:id/messages',
    quoi: 'Écrire dans le fil du signalement (F6.3, F6.4)',
  },
  {
    methode: 'POST',
    chemin: '/signalements/:id/resoudre',
    quoi: 'C’est réglé (F6.3)',
  },
  { methode: 'POST', chemin: '/commandes/:id/avis', quoi: 'Laisser un avis (F6.1)' },
  { methode: 'GET', chemin: '/commandes/:id/avis', quoi: 'Mon avis sur une commande (F6.1)' },
] as const;

function lireCle(req: FastifyRequest): string {
  const brut = req.headers[HEADERS.idempotency.toLowerCase()];
  const parse = idempotencyKeySchema.safeParse(typeof brut === 'string' ? brut : undefined);
  if (!parse.success) throw erreurs.cleIdempotenceManquante();
  return parse.data;
}

export function enregistrerRoutesLitige(
  app: FastifyInstance,
  db: PrismaClient,
  stockage: Stockage,
  limiteur: Limiteur = new Limiteur(),
): void {
  const debit = async (userId: string) => {
    const verdict = await limiteur.verifier(`signalement:${userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
  };

  /** Une écriture : identité, débit, clé d'idempotence, saisie validée. */
  const ecriture =
    <T>(
      chemin: (id: string) => string,
      schema: z.ZodType<T> | null,
      geste: (userId: string, id: string, saisie: T) => Promise<unknown>,
      statut = 200,
    ) =>
    async (req: FastifyRequest, reply: FastifyReply) => {
      const identite = exigerIdentite(req.identite);
      const { id } = req.params as { id: string };
      const r = await executerUneSeuleFois(
        db,
        {
          cle: lireCle(req),
          methode: 'POST',
          chemin: chemin(id),
          corps: req.body ?? null,
          utilisateurId: identite.userId,
        },
        async () => {
          await debit(identite.userId);
          const saisie = schema ? schema.safeParse(req.body ?? {}) : null;
          if (saisie && !saisie.success) {
            throw erreurs.requeteInvalide(champsFautifs(saisie.error.issues));
          }
          return {
            status: statut,
            corps: await geste(identite.userId, id, (saisie?.data ?? undefined) as T),
          };
        },
      );
      return reply.code(r.status).send(r.corps);
    };

  // ── F6.4 — les photos : un corps binaire, dans sa propre portée ─────────
  void app.register(async (portee) => {
    portee.addContentTypeParser(
      [...article.PHOTO_TYPES],
      { parseAs: 'buffer', bodyLimit: article.PHOTO_MAX_BYTES },
      (_req, corps, fait) => fait(null, corps),
    );
    portee.post(contrat.PATHS.photos, async (req, reply) => {
      const identite = exigerIdentite(req.identite);
      const cle = lireCle(req);
      const octets = req.body;
      if (!Buffer.isBuffer(octets) || octets.length === 0) {
        throw new ErreurMetier('PHOTO_INVALIDE', 400, 'error.photo_invalid');
      }
      // L'empreinte des octets, pas les octets, dans la trace d'idempotence.
      const empreinte = createHash('sha256').update(octets).digest('hex');
      const r = await executerUneSeuleFois(
        db,
        {
          cle,
          methode: 'POST',
          chemin: contrat.PATHS.photos,
          corps: { empreinte },
          utilisateurId: identite.userId,
        },
        async () => {
          await debit(identite.userId);
          return {
            status: 201,
            corps: await signalements.envoyerPhoto(stockage, identite.userId, octets),
          };
        },
      );
      return reply.code(r.status).send(r.corps);
    });
  });

  // ── F6.3 — le dossier ───────────────────────────────────────────────────
  app.post(
    '/commandes/:id/signalement',
    ecriture(
      contrat.PATHS.ouvrir,
      contrat.DisputeOpenSchema,
      (u, id, s) => signalements.ouvrir(db, stockage, u, id, s),
      201,
    ),
  );

  app.get('/commandes/:id/signalement', async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id } = req.params as { id: string };
    // Des photos et des échanges personnels : jamais en cache intermédiaire.
    return reply
      .code(200)
      .header('Cache-Control', 'no-store')
      .send(await signalements.lire(db, stockage, identite.userId, id));
  });

  app.post(
    '/signalements/:id/messages',
    ecriture(contrat.PATHS.messages, contrat.DisputeMessageCreateSchema, (u, id, s) =>
      signalements.ecrire(db, stockage, u, id, s),
    ),
  );

  // ── F6.1 — les avis vérifiés ────────────────────────────────────────────
  app.post(
    '/commandes/:id/avis',
    ecriture(
      contrat.PATHS.avis,
      contrat.ReviewCreateSchema,
      (u, id, s) => avis.creer(db, u, id, s),
      201,
    ),
  );

  app.get('/commandes/:id/avis', async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id } = req.params as { id: string };
    return reply.code(200).send(await avis.lireMien(db, identite.userId, id));
  });

  app.post(
    '/signalements/:id/resoudre',
    ecriture(contrat.PATHS.resoudre, null, (u, id) => signalements.resoudre(db, stockage, u, id)),
  );
}
