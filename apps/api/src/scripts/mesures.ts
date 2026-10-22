/**
 * Les quatre mesures fondatrices du pilote — F11.7 (R-O2), version pilote
 *
 * Lues chaque matin par l'équipe. Pas encore d'écran d'administration (aucun
 * compte opérateur ne se connecte aujourd'hui) : comme `argent`, la commande
 * se lance sur le serveur. Chaque chiffre est suivi de sa définition, mot
 * pour mot — c'est ce qui évite deux lectures différentes en réunion.
 *
 * Usage (depuis la racine) :
 *   pnpm --filter @jp/api mesures            les 7 derniers jours
 *   pnpm --filter @jp/api mesures 30         les 30 derniers jours
 *   pnpm --filter @jp/api mesures tout       depuis le lancement
 */
import { ariary, formatBare } from '@jp/money';
import { db, fermerDb } from '../plateforme/db.js';
import { service as exploitation, type Ratio } from '../modules/exploitation/index.js';

const JOUR_MS = 86_400_000;
const { mesurer, DEFINITIONS } = exploitation.mesures;

const ar = (n: number) => `${formatBare(ariary(n))} Ar`;
const pct = (r: Ratio) =>
  r.sur === 0 ? '—' : `${Math.round((r.part * 100) / r.sur)} %  (${r.part} sur ${r.sur})`;
/** Une commande en ligne : sa sortie est la réponse, pas un journal. */
const dire = (x = '') => process.stdout.write(`${x}\n`);

function bloc(cle: keyof typeof DEFINITIONS, valeur: string, detail?: string): void {
  dire(`\n${DEFINITIONS[cle].titre}`);
  dire(`  ${valeur}`);
  if (detail) dire(`  ${detail}`);
  dire(`  · ${DEFINITIONS[cle].definition}`);
}

async function main(): Promise<void> {
  const arg = process.argv[2] ?? '7';
  const jours = arg === 'tout' ? null : Number(arg);
  if (jours !== null && !(Number.isInteger(jours) && jours > 0)) {
    console.error('Usage : mesures [jours | tout]');
    process.exitCode = 2;
    return;
  }
  const jusqua = new Date();
  const depuis = jours === null ? new Date(0) : new Date(jusqua.getTime() - jours * JOUR_MS);
  const m = await mesurer(db(), depuis, jusqua);

  dire(
    `Les quatre mesures — ${jours === null ? 'depuis le lancement' : `${jours} derniers jours`}`,
  );
  const v = m.ventesNonConclues;
  bloc(
    'ventesNonConclues',
    pct(v.total),
    `en direct ${pct(v.direct)} · hors direct ${pct(v.horsDirect)}`,
  );
  const t = m.tempsAdministratif;
  bloc(
    'tempsAdministratif',
    t.minutesParHeure === null ? '—' : `${t.minutesParHeure} min`,
    `${t.directs} direct(s) mesuré(s), ${t.enCours} en cours d'expédition`,
  );
  bloc('abandonsPaiement', pct(m.abandonsPaiement));
  bloc(
    'stockImmobilise',
    ar(m.stockImmobilise.valeur),
    `${m.stockImmobilise.reservations} réservation(s) échue(s)`,
  );

  const h = m.hypotheses;
  dire('\nHypothèses à valider');
  dire(`  Commandes payées        ${h.commandesPayees}`);
  dire(`  Panier moyen            ${h.panierMoyen === null ? '—' : ar(h.panierMoyen)}`);
  dire(`  Part du CA hors direct  ${pct(h.partHorsDirect)}`);
  dire(`  Taux de signalement     ${pct(h.signalements)}`);
  dire();
}

try {
  await main();
} finally {
  await fermerDb();
}
