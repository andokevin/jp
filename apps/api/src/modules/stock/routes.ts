/**
 * Stock — déclaration des routes
 *
 * Validation Zod depuis `@jp/contracts`. **Aucune logique métier ici** :
 * une route lit la requête, appelle le service, met en forme la réponse.
 *
 * F1.10 — les réservations sont ouvertes au compte **et** à la session
 * invitée (`INVITE`, F0.10) : on réserve avant d'avoir un compte. Le porteur
 * est toujours celui de la requête.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { HEADERS, idempotencyKeySchema, reservation as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { INVITE } from '../../plateforme/acces.js';
import { Limiteur } from '../../plateforme/debit.js';
import { champsFautifs, erreurs } from '../../plateforme/erreurs.js';
import { executerUneSeuleFois } from '../../plateforme/idempotence.js';
import { EVENEMENTS, mesurer } from '../../observabilite/index.js';
import { ERREURS } from './erreurs.js';
import * as reservations from './reservations.js';
import type { Porteur } from './reservations.js';

export const routes = [
  { methode: 'POST', chemin: '/reservations', quoi: '« Je prends » (F1.10)' },
  { methode: 'GET', chemin: '/reservations/:id', quoi: 'Ma réservation (F1.10)' },
  { methode: 'DELETE', chemin: '/reservations/:id', quoi: 'Annuler ma réservation (F1.10)' },
] as const;

/** F1.10 — un appui répété vite ; une personne ne réserve pas cent fois par minute. */
export const PLAFOND_RESERVATIONS = { max: 30, fenetreMs: 60_000 } as const;

function porteurDe(req: FastifyRequest): Porteur {
  if (req.identite) return { userId: req.identite.userId };
  if (req.invite) return { guestSessionId: req.invite.guestSessionId };
  throw erreurs.nonAuthentifie();
}

/**
 * Revue F1.10 — une variante très disputée : le verrou attendu au-delà du
 * délai de transaction (Prisma `P2028`) devient 503 « réessayez », pas 500.
 */
async function occupe<T>(travail: Promise<T>): Promise<T> {
  try {
    return await travail;
  } catch (e) {
    if ((e as { code?: unknown }).code === 'P2028') throw ERREURS.SERVICE_OCCUPE();
    throw e;
  }
}

const cleDebit = (p: Porteur) => `reservation:${p.userId ?? `g:${p.guestSessionId}`}`;

export function enregistrerRoutesReservation(
  app: FastifyInstance,
  db: PrismaClient,
  limiteur: Limiteur = new Limiteur(),
): void {
  app.post(contrat.PATHS.reservations, INVITE, async (req, reply) => {
    const porteur = porteurDe(req);
    const verdict = await limiteur.verifier(cleDebit(porteur), PLAFOND_RESERVATIONS);
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const brut = req.headers[HEADERS.idempotency.toLowerCase()];
    const cle = idempotencyKeySchema.safeParse(typeof brut === 'string' ? brut : undefined);
    if (!cle.success) throw erreurs.cleIdempotenceManquante();
    const r = await executerUneSeuleFois(
      db,
      {
        cle: cle.data,
        methode: 'POST',
        chemin: contrat.PATHS.reservations,
        // La clé est rattachée au porteur : une clé rejouée par un autre ne
        // rend pas sa réservation (l'invité n'a pas d'identifiant de compte).
        corps: { corps: req.body, porteur },
        ...(porteur.userId ? { utilisateurId: porteur.userId } : {}),
      },
      async () => {
        const parse = contrat.ReservationCreateSchema.safeParse(req.body);
        if (!parse.success) {
          throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
        }
        const { issue, reservation } = await occupe(reservations.reserver(db, porteur, parse.data));
        if (issue === 'creee') mesurer(EVENEMENTS.reservationPrise, { origine: parse.data.origin });
        return {
          status: issue === 'creee' ? 201 : issue === 'enFile' ? 202 : 200,
          corps: reservation,
        };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  app.get('/reservations/:id', INVITE, async (req, reply) => {
    const { id } = req.params as { id: string };
    return reply.code(200).send(await reservations.lire(db, porteurDe(req), id));
  });

  // DELETE sans clé d'idempotence : annuler deux fois ne fait rien de plus
  // (la seconde reçoit RESERVATION_TERMINEE, sans effet). L'erreur est levée
  // ICI, après la transaction : l'expiration paresseuse faite en chemin reste
  // écrite (revue).
  app.delete('/reservations/:id', INVITE, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { reservation, deja } = await occupe(reservations.annuler(db, porteurDe(req), id));
    if (deja) throw ERREURS.RESERVATION_TERMINEE();
    return reply.code(200).send(reservation);
  });
}
