/**
 * Notification — déclaration des routes
 *
 * Validation Zod depuis `@jp/contracts`. **Aucune logique métier ici** :
 * une route lit la requête, appelle le service, met en forme la réponse.
 */
import type { FastifyInstance } from 'fastify';
import { notification as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { exigerIdentite } from '../../plateforme/auth.js';
import { Limiteur, REGLES } from '../../plateforme/debit.js';
import { champsFautifs, erreurs } from '../../plateforme/erreurs.js';
import * as boite from './boite.js';
import { enregistrerAppareil, retirerAppareil } from './push.js';

/** Les routes du domaine. Remplies au fil des fonctionnalités. */
export const routes = [
  { methode: 'GET', chemin: contrat.PATHS.liste, quoi: 'Ma boîte de notifications (F13.3)' },
  { methode: 'POST', chemin: contrat.PATHS.lues, quoi: 'Marquer des notifications lues (F13.3)' },
  { methode: 'PUT', chemin: contrat.PATHS.appareil, quoi: 'Le jeton push de cet appareil (F13.3)' },
  {
    methode: 'POST',
    chemin: contrat.PATHS.appareilRetrait,
    quoi: 'Retirer cet appareil à la déconnexion (F13.3)',
  },
] as const;

export function enregistrerRoutesNotification(
  app: FastifyInstance,
  db: PrismaClient,
  limiteur: Limiteur = new Limiteur(),
): void {
  app.get(contrat.PATHS.liste, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    // Des titres et des corps personnels : pas de cache intermédiaire.
    return reply
      .code(200)
      .header('Cache-Control', 'no-store')
      .send(await boite.lister(db, identite.userId));
  });

  // Marquer lu est idempotent par nature : pas de clé d'idempotence exigée.
  app.post(contrat.PATHS.lues, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const verdict = await limiteur.verifier(`notifications:${identite.userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const saisie = contrat.NotificationsReadSchema.safeParse(req.body ?? {});
    if (!saisie.success) throw erreurs.requeteInvalide(champsFautifs(saisie.error.issues));
    return reply.code(200).send(await boite.marquerLues(db, identite.userId, saisie.data));
  });

  // F13.3 — enregistrer un jeton est idempotent par nature (upsert sur le jeton).
  app.put(contrat.PATHS.appareil, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const verdict = await limiteur.verifier(`appareil:${identite.userId}`, REGLES.ecriture);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const saisie = contrat.PushTokenSchema.safeParse(req.body ?? {});
    if (!saisie.success) throw erreurs.requeteInvalide(champsFautifs(saisie.error.issues));
    return reply.code(200).send(await enregistrerAppareil(db, identite, saisie.data));
  });

  app.post(contrat.PATHS.appareilRetrait, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const saisie = contrat.PushTokenSchema.pick({ token: true }).safeParse(req.body ?? {});
    if (!saisie.success) throw erreurs.requeteInvalide(champsFautifs(saisie.error.issues));
    return reply.code(200).send(await retirerAppareil(db, identite.userId, saisie.data.token));
  });
}
