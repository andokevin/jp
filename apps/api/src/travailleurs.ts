/**
 * Le processus des travailleurs — ce qui consomme les files
 *
 * **Un processus à part de l'API**, pour deux raisons. Un travailleur qui lit
 * chez un prestataire lent ne doit pas prendre de place dans la boucle qui
 * répond aux applications ; et l'API doit pouvoir redémarrer sans perdre un
 * travail en cours — BullMQ le redistribue à un travailleur vivant.
 *
 * Comme `main.ts`, il assemble et ne calcule jamais.
 *
 * Usage : `pnpm --filter @jp/api travailleurs`
 */
import { db, fermerDb } from './plateforme/db.js';
import { configPaiement, configVerification } from './plateforme/config.js';
import { clientPapi } from './modules/paiement/papi.js';
import { dependancesVerification } from './modules/identite/index.js';
import type { Worker } from 'bullmq';
import { fermerFiles, file, travailleur } from './jobs/index.js';
import { PERIODE_RECONCILIATION_MS, TACHES, traiterVerification } from './jobs/verification.js';
import {
  MOTIF_ALERTES,
  PERIODE_RETOURS_MS,
  TACHE_ALERTES,
  TACHE_RETOURS,
  traiterAlertesStock,
} from './jobs/alertes-stock.js';
import { MOTIF_DELAIS, TACHE_DELAIS, traiterDelaisExpedition } from './jobs/delais-expedition.js';
import { MOTIF_PURGE, TACHE_PURGE, traiterPurgeRetention } from './jobs/purge-retention.js';
import { MOTIF_RANGS, TACHE_RANGS, traiterRangsClients } from './jobs/rang-client.js';
import { PERIODE_PUSH_MS, TACHE_PUSH, traiterEnvoiPush } from './jobs/envoi-push.js';
import { expoPush } from './modules/notification/index.js';
import {
  PERIODE_RATTRAPAGE_MS,
  TACHE_RATTRAPAGE,
  traiterRattrapagePaiements,
} from './jobs/rattrapage-paiements.js';
import {
  PERIODE_EXPIRATION_MS,
  TACHE_EXPIRATION,
  traiterExpirationReservation,
} from './jobs/expiration-reservation.js';
import {
  PERIODE_FIN_PROMOTIONS_MS,
  TACHE_FIN_PROMOTIONS,
  traiterFinPromotions,
} from './jobs/fin-promotions.js';
import {
  MOTIF_BALAYAGE,
  TACHE_BALAYAGE,
  traiterSuppressionCompte,
} from './jobs/suppression-compte.js';

const base = db();
const cfg = configVerification(process.env);

const travailleurs: Worker[] = [];

// F0.11 — toujours actif : l'anonymisation ne dépend d'aucun prestataire.
travailleurs.push(
  travailleur('suppression-compte', traiterSuppressionCompte(base), { concurrence: 1 }),
);
await file('suppression-compte').upsertJobScheduler(
  TACHE_BALAYAGE,
  { pattern: MOTIF_BALAYAGE },
  { name: TACHE_BALAYAGE, data: {} },
);

// F1.10 (D4) — le travail le plus critique : s'il s'arrête, le stock se bloque.
// L'expiration paresseuse (à chaque lecture) couvre les passages manqués.
travailleurs.push(
  travailleur('expiration-reservation', traiterExpirationReservation(base), { concurrence: 1 }),
);
await file('expiration-reservation').upsertJobScheduler(
  TACHE_EXPIRATION,
  { every: PERIODE_EXPIRATION_MS },
  { name: TACHE_EXPIRATION, data: {} },
);

// V2-2 (F1.9, R-U11) — toujours actif : une promotion finie rend son prix d'avant.
travailleurs.push(
  travailleur('promotion-programmee', traiterFinPromotions(base), { concurrence: 1 }),
);
await file('promotion-programmee').upsertJobScheduler(
  TACHE_FIN_PROMOTIONS,
  { every: PERIODE_FIN_PROMOTIONS_MS },
  { name: TACHE_FIN_PROMOTIONS, data: {} },
);

// F1.6 (D3) — toujours actif : les alertes de rupture ne dépendent de rien.
travailleurs.push(travailleur('alertes-stock', traiterAlertesStock(base), { concurrence: 1 }));
await file('alertes-stock').upsertJobScheduler(
  TACHE_ALERTES,
  { pattern: MOTIF_ALERTES },
  { name: TACHE_ALERTES, data: {} },
);
// V2-7 (F7.4) — même file : les retours en stock, chaque minute.
await file('alertes-stock').upsertJobScheduler(
  TACHE_RETOURS,
  { every: PERIODE_RETOURS_MS },
  { name: TACHE_RETOURS, data: {} },
);

// F5.9 (D1) — toujours actif : le délai affiché avant l'achat ne dépend de rien.
travailleurs.push(
  travailleur('delais-expedition', traiterDelaisExpedition(base), { concurrence: 1 }),
);
await file('delais-expedition').upsertJobScheduler(
  TACHE_DELAIS,
  { pattern: MOTIF_DELAIS },
  { name: TACHE_DELAIS, data: {} },
);

// F13.3 (lot MVP 3) — toujours actif : sans appareil enregistré, rien ne part.
// EXPO_ACCESS_TOKEN est facultatif (la « sécurité renforcée » d'Expo).
const jetonExpo = process.env['EXPO_ACCESS_TOKEN']?.trim();
travailleurs.push(
  travailleur(
    'notification',
    traiterEnvoiPush(base, expoPush(jetonExpo ? { jetonAcces: jetonExpo } : {})),
    { concurrence: 1 },
  ),
);
await file('notification').upsertJobScheduler(
  TACHE_PUSH,
  { every: PERIODE_PUSH_MS },
  { name: TACHE_PUSH, data: {} },
);

// F13.7 (RC-4) — toujours actif : les durées annoncées s'appliquent sans condition.
travailleurs.push(travailleur('purge-retention', traiterPurgeRetention(base), { concurrence: 1 }));
await file('purge-retention').upsertJobScheduler(
  TACHE_PURGE,
  { pattern: MOTIF_PURGE },
  { name: TACHE_PURGE, data: {} },
);

// V2-11 (F7.18, R-R10) — chaque nuit, le rang client : rattrapage, paliers échus, avertissements.
travailleurs.push(travailleur('rang-client', traiterRangsClients(base), { concurrence: 1 }));
await file('rang-client').upsertJobScheduler(
  TACHE_RANGS,
  { pattern: MOTIF_RANGS },
  { name: TACHE_RANGS, data: {} },
);

// F4.10 (RB10) — le filet des paiements : seulement si Papi est configuré.
const cfgPaiement = configPaiement(process.env);
if (cfgPaiement) {
  const deps = {
    prestataire: clientPapi({ cle: cfgPaiement.cle, urlBase: cfgPaiement.urlBase }),
    urlNotification: cfgPaiement.urlNotification,
    urlRetour: cfgPaiement.urlRetour,
    modeTest: cfgPaiement.modeTest,
  };
  // Un à la fois : deux passages simultanés reliraient les mêmes tentatives.
  travailleurs.push(
    travailleur('rattrapage-paiements', traiterRattrapagePaiements(base, deps), {
      concurrence: 1,
    }),
  );
  await file('rattrapage-paiements').upsertJobScheduler(
    TACHE_RATTRAPAGE,
    { every: PERIODE_RATTRAPAGE_MS },
    { name: TACHE_RATTRAPAGE, data: {} },
  );
} else {
  console.warn('[travailleurs] PAPI_CLE absent — file `rattrapage-paiements` non consommée.');
}

if (cfg) {
  const deps = dependancesVerification(cfg);
  // Deux à la fois : chaque travail appelle Didit, et un débit de sortie
  // modeste vaut mieux qu'une salve de 429.
  travailleurs.push(
    travailleur('verification', traiterVerification(base, deps), { concurrence: 2 }),
  );
  // Répétition posée par clé fixe : redémarrer le processus ne l'empile pas deux fois.
  await file('verification').upsertJobScheduler(
    TACHES.reconciliation,
    { every: PERIODE_RECONCILIATION_MS },
    { name: TACHES.reconciliation, data: {} },
  );
} else {
  console.warn('[travailleurs] vérification non configurée — file `verification` non consommée.');
}

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    void (async () => {
      await Promise.all(travailleurs.map((t) => t.close()));
      await fermerFiles();
      await fermerDb();
      process.exit(0);
    })();
  });
}
