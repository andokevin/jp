/**
 * jobs-verification.test.ts — l'adaptateur BullMQ de la vérification (F0.6), SANS Redis
 *
 * Deux choses à prouver, et ni l'une ni l'autre n'a besoin d'une file :
 *
 *   1. `cleDecision` rend un identifiant que BullMQ ACCEPTE. BullMQ lève
 *      « Custom Id cannot contain : » pour tout `jobId` qui contient `:` sans
 *      être à trois segments (la forme réservée aux travaux répétés), et
 *      « Custom Id cannot be integers » pour un entier. La règle est recopiée
 *      de `bullmq/dist/cjs/classes/job.js` : si BullMQ la change, ce test est
 *      l'endroit à relire.
 *   2. `traiterVerification` aiguille par `job.name` : `decision` →
 *      `appliquerDecision`, `reconciliation` → `reconcilier`. On l'observe par
 *      les requêtes qu'un FAUX client Prisma reçoit — chacune des deux
 *      fonctions a une première requête qui lui est propre.
 */
import { describe, expect, it, vi } from 'vitest';
import type { Job } from 'bullmq';
import type { PrismaClient } from '../src/genere/prisma/client.js';
import { cleDecision, TACHES, traiterVerification } from '../src/jobs/verification.js';
import type { Prestataire } from '../src/modules/identite/prestataire/didit.js';
import type { DependancesVerification } from '../src/modules/identite/index.js';

/** La validation d'un `jobId` personnalisé, telle que BullMQ l'applique (Job.validateOptions). */
function bullmqAccepte(jobId: string): boolean {
  if (`${parseInt(jobId, 10)}` === jobId) return false;
  if (jobId.includes(':') && jobId.split(':').length !== 3) return false;
  return true;
}

describe('cleDecision', () => {
  it("cleDecision('abc') vaut 'didit-abc' et ne contient pas ':'", () => {
    expect(cleDecision('abc')).toBe('didit-abc');
    expect(cleDecision('abc')).not.toContain(':');
    expect(bullmqAccepte(cleDecision('abc'))).toBe(true);
  });

  it('un event_id réel (UUID) ou numérique donne une clé acceptée par BullMQ', () => {
    for (const id of ['7f3c2a9e-1b4d-4c8e-9a6f-2d5b8e1c0a3f', '123456', '0']) {
      const cle = cleDecision(id);
      expect(cle).not.toContain(':');
      expect(bullmqAccepte(cle)).toBe(true);
    }
  });

  it("contre-épreuve : la forme 'didit:<id>' serait REFUSÉE par BullMQ", () => {
    expect(bullmqAccepte('didit:abc')).toBe(false);
    expect(bullmqAccepte('123')).toBe(false);
  });
});

/** Un faux client Prisma : seules les méthodes que les deux chemins touchent. */
function fauxDb() {
  const verificationSession = {
    findUnique: vi.fn(async () => null),
    updateMany: vi.fn(async () => ({ count: 0 })),
    findMany: vi.fn(async () => []),
  };
  return { db: { verificationSession } as unknown as PrismaClient, verificationSession };
}

function fauxDeps() {
  const prestataire: Prestataire = {
    creerSession: vi.fn(),
    lireDecision: vi.fn(),
    lienPiece: vi.fn(),
  };
  const deps: DependancesVerification = { prestataire, poivre: 'x'.repeat(32) };
  return { deps, prestataire };
}

function unJob(name: string, data: unknown): Job<never> {
  return { name, data } as unknown as Job<never>;
}

describe('traiterVerification', () => {
  it("name 'decision' : appliquerDecision sur le sessionId du travail (et PAS reconcilier)", async () => {
    const { db, verificationSession } = fauxDb();
    const { deps, prestataire } = fauxDeps();

    await traiterVerification(db, deps)(unJob(TACHES.decision, { sessionId: 'sess-abc' }));

    // Première requête d'`appliquerDecision` : la tentative par session.
    expect(verificationSession.findUnique).toHaveBeenCalledTimes(1);
    expect(verificationSession.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { sessionPrestataire: 'sess-abc' } }),
    );
    // Session inconnue : on s'arrête là, sans prestataire.
    expect(prestataire.lireDecision).not.toHaveBeenCalled();
    expect(verificationSession.updateMany).not.toHaveBeenCalled();
    expect(verificationSession.findMany).not.toHaveBeenCalled();
  });

  it("name 'reconciliation' : reconcilier (purge + tentatives à relire), PAS appliquerDecision", async () => {
    const { db, verificationSession } = fauxDb();
    const { deps } = fauxDeps();

    await traiterVerification(db, deps)(unJob(TACHES.reconciliation, {}));

    // La purge (updateMany) puis la liste à relire (findMany).
    expect(verificationSession.updateMany).toHaveBeenCalledTimes(1);
    expect(verificationSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ statutPrestataire: 'Expired' }) }),
    );
    expect(verificationSession.findMany).toHaveBeenCalledTimes(1);
    expect(verificationSession.findUnique).not.toHaveBeenCalled();
  });

  it("'decision' sans sessionId, ou nom inconnu : rien n'est appelé, rien ne lève", async () => {
    const { db, verificationSession } = fauxDb();
    const { deps } = fauxDeps();
    const traiter = traiterVerification(db, deps);

    await traiter(unJob(TACHES.decision, {}));
    await traiter(unJob('autre-chose', { sessionId: 'sess-abc' }));

    expect(verificationSession.findUnique).not.toHaveBeenCalled();
    expect(verificationSession.updateMany).not.toHaveBeenCalled();
    expect(verificationSession.findMany).not.toHaveBeenCalled();
  });
});
