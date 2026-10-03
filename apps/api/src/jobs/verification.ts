/**
 * La file `verification` — F0.6, spec technique §5.1 et §7
 *
 * Deux tâches, et aucune logique ici : l'adaptateur BullMQ appelle le module
 * `identite` par sa façade. Le travailleur ne décide rien, il relaie.
 *
 * · `decision` — empilée par le webhook, porteuse du seul `sessionId`. La clé
 *   métier est l'`event_id` de Didit (`cleDecision`) : un même webhook rejoué n'empile qu'un
 *   travail. Deux webhooks DIFFÉRENTS pour la même session empilent deux
 *   travaux, et c'est voulu — le second trouve la tentative décidée et sort.
 * · `reconciliation` — répétée toutes les dix minutes (§7).
 *
 * `PrestataireIndisponible` n'est pas rattrapé : le travail échoue, BullMQ
 * réessaie cinq fois avec recul exponentiel *(OPTIONS_DEFAUT)*, et la
 * réconciliation rattrape ce qui aurait épuisé ses essais.
 */
import type { Job } from 'bullmq';
import type { PrismaClient } from '../genere/prisma/client.js';
import { verificationBoutique, type DependancesVerification } from '../modules/identite/index.js';
import { empiler } from './index.js';

export interface TacheDecision {
  readonly sessionId: string;
}

export const TACHES = { decision: 'decision', reconciliation: 'reconciliation' } as const;

/** Toutes les dix minutes — le délai du §7. */
export const PERIODE_RECONCILIATION_MS = 10 * 60_000;

/**
 * La clé BullMQ d'un webhook. **Un tiret, pas deux-points** : BullMQ refuse
 * tout identifiant personnalisé qui contient `:` sauf à trois segments (la
 * forme qu'il réserve aux travaux répétés) — `didit:<id>` lèverait, et chaque
 * webhook rendrait 500.
 */
export function cleDecision(eventId: string): string {
  return `didit-${eventId}`;
}

/** Ce que la route du webhook reçoit en `empiler` (voir `OptionsVerification`). */
export function empilerDecision(sessionId: string, eventId: string | null): Promise<void> {
  return empiler<TacheDecision>(
    'verification',
    TACHES.decision,
    { sessionId },
    // Sans `event_id`, pas de clé : mieux vaut deux lectures qu'un signal perdu.
    eventId !== null ? { cleMetier: cleDecision(eventId) } : {},
  ).then(() => undefined);
}

export function traiterVerification(db: PrismaClient, deps: DependancesVerification) {
  return async (job: Job<TacheDecision | Record<string, never>>): Promise<void> => {
    if (job.name === TACHES.reconciliation) {
      await verificationBoutique.reconcilier(db, deps);
      return;
    }
    if (job.name === TACHES.decision && 'sessionId' in job.data) {
      await verificationBoutique.appliquerDecision(db, deps, job.data.sessionId);
    }
  };
}
