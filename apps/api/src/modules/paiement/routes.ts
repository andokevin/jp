/**
 * Paiement — déclaration des routes
 *
 * Validation Zod depuis `@jp/contracts`. **Aucune logique métier ici** :
 * une route lit la requête, appelle le service, met en forme la réponse.
 *
 * F4.1 — deux routes à compte (démarrer, relire) et une publique : la
 * notification que Papi envoie depuis Internet. Celle-ci n'a ni session ni
 * clé d'idempotence ; elle est protégée par le jeton du lien et par la
 * relecture (D3), et bornée par adresse IP.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { HEADERS, idempotencyKeySchema, payment as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { PUBLIQUE } from '../../plateforme/acces.js';
import { exigerIdentite } from '../../plateforme/auth.js';
import { Limiteur, REGLES, reseauIp } from '../../plateforme/debit.js';
import { champsFautifs, erreurs } from '../../plateforme/erreurs.js';
import { executerUneSeuleFois } from '../../plateforme/idempotence.js';
import { service as catalogue } from '../catalogue/index.js';
import * as paiements from './paiements.js';
import * as reversements from './reversements.js';

/** Les routes du domaine. Remplies au fil des fonctionnalités. */
export const routes = [
  { methode: 'POST', chemin: '/commandes/:id/paiement', quoi: 'Payer ma commande (F4.1)' },
  { methode: 'GET', chemin: '/commandes/:id/paiement', quoi: 'Où en est mon paiement (F4.1)' },
  {
    methode: 'POST',
    chemin: '/paiements/papi/notification',
    quoi: 'Notification de Papi (F4.1, publique)',
  },
  { methode: 'GET', chemin: contrat.PATHS.argent, quoi: 'Ce que JP doit à ma boutique (lot 6)' },
  { methode: 'GET', chemin: contrat.PATHS.moyens, quoi: 'Les moyens de paiement proposés (lot P)' },
  {
    methode: 'POST',
    chemin: contrat.PATHS.webhookC4M,
    quoi: 'Webhook de C4M (lot P, public, signé)',
  },
] as const;

/** Le seul contenu lu de la notification : la référence et le jeton (D3). */
const NotificationSchema = z.object({
  merchantPaymentReference: z.string().min(1).max(100),
  notificationToken: z.string().min(1).max(500),
});

function lireCle(req: FastifyRequest): string {
  const brut = req.headers[HEADERS.idempotency.toLowerCase()];
  const parse = idempotencyKeySchema.safeParse(typeof brut === 'string' ? brut : undefined);
  if (!parse.success) throw erreurs.cleIdempotenceManquante();
  return parse.data;
}

export function enregistrerRoutesPaiement(
  app: FastifyInstance,
  db: PrismaClient,
  deps: paiements.DependancesPaiement | null,
  limiteur: Limiteur = new Limiteur(),
  /** Lot P — le second prestataire ; absent : seul Papi est proposé. */
  c4m: paiements.DependancesC4M | null = null,
): void {
  app.get(contrat.PATHS.moyens, async (req, reply) => {
    exigerIdentite(req.identite);
    const moyens: contrat.PaymentOptions = { papi: deps !== null, c4mMvola: c4m !== null };
    return reply.code(200).send(moyens);
  });

  app.post('/commandes/:id/paiement', async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id } = req.params as { id: string };
    const verdict = await limiteur.verifier(`paiement:${identite.userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const r = await executerUneSeuleFois(
      db,
      {
        cle: lireCle(req),
        methode: 'POST',
        chemin: contrat.PATHS.paiement(id),
        corps: req.body ?? null,
        utilisateurId: identite.userId,
      },
      async () => {
        // Sans corps : Papi, comme avant le lot P.
        const parse = contrat.PaymentStartSchema.safeParse(req.body ?? {});
        if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
        const telephone =
          parse.data.provider === 'c4m' ? contrat.numeroMvola(parse.data.phone ?? '') : null;
        return {
          status: 200,
          corps: await paiements.demarrer(
            db,
            deps,
            identite.userId,
            id,
            new Date(),
            telephone ? { deps: c4m, telephone } : undefined,
          ),
        };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  app.get('/commandes/:id/paiement', async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id } = req.params as { id: string };
    // Chaque lecture peut interroger Papi : bornée comme une écriture.
    const verdict = await limiteur.verifier(`paiement-lu:${identite.userId}`, REGLES.lecture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    return reply
      .code(200)
      .send(await paiements.lire(db, deps, identite.userId, id, new Date(), c4m));
  });

  // Lot MVP 6 — ce que JP doit à la boutique, et ses mouvements. Lecture seule :
  // un versement ne s'inscrit que par la commande d'exploitation (`scripts/argent.ts`).
  app.get(contrat.PATHS.argent, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await catalogue.boutique.exiger(db, identite.userId);
    return reply
      .code(200)
      .header('Cache-Control', 'no-store')
      .send(await reversements.situation(db, shopId));
  });

  // Lot P — le webhook C4M : la signature se calcule sur le corps BRUT. Dans sa
  // propre portée, le JSON est lu comme texte (le reste de l'API garde son analyseur).
  void app.register(async (portee) => {
    portee.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, corps, fait) =>
      fait(null, corps),
    );
    portee.post(contrat.PATHS.webhookC4M, PUBLIQUE, async (req, reply) => {
      const verdict = await limiteur.verifier(`c4m:${reseauIp(req.ip)}`, REGLES.ecriture);
      if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
      const brut = typeof req.body === 'string' ? req.body : '';
      const signature = req.headers['c4m-signature'];
      await paiements.notifierC4M(
        db,
        c4m,
        brut,
        typeof signature === 'string' ? signature : undefined,
      );
      return reply.code(200).send({ recu: true });
    });
  });

  app.post(contrat.PATHS.notificationPapi, PUBLIQUE, async (req, reply) => {
    const verdict = await limiteur.verifier(`papi:${reseauIp(req.ip)}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const corps = NotificationSchema.safeParse(req.body);
    // Aucun détail en retour : l'adresse est publique.
    if (!corps.success) throw erreurs.requeteInvalide();
    await paiements.notifier(db, deps, corps.data);
    return reply.code(200).send({ recu: true });
  });
}
