/**
 * La commande d'exploitation de l'argent — lot MVP 6 (DP-07 amendé)
 *
 * En v1, tout l'argent arrive sur le compte de JP. Cette commande dit ce qu'il
 * faut reverser à chaque boutique et rendre à chaque acheteuse, puis **inscrit**
 * un virement déjà fait (mobile money, à la main). Aucune route publique n'écrit
 * de l'argent : seule une personne qui a accès au serveur le peut.
 *
 * Usage (depuis la racine) :
 *   pnpm --filter @jp/api argent liste
 *   pnpm --filter @jp/api argent reverser <shopId> <montant> <référence>
 *   pnpm --filter @jp/api argent rembourser <userId> <montant> <référence>
 *
 * Rejouer la même référence n'écrit rien de plus. Un montant au-delà du
 * disponible (ou du dû) est refusé.
 */
import { ariary, formatBare } from '@jp/money';
import { db, fermerDb } from '../plateforme/db.js';
import { service as paiement } from '../modules/paiement/index.js';

const base = db();
const [commande, id, montantBrut, reference] = process.argv.slice(2);

const ar = (n: number) => `${formatBare(ariary(n))} Ar`;
/** Une commande en ligne : sa sortie est la réponse, pas un journal. */
const dire = (...x: unknown[]) =>
  process.stdout.write(
    `${x.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' ')}\n`,
  );

async function liste(): Promise<void> {
  const boutiques = await paiement.argent.soldes(base);
  dire('\n— À reverser aux boutiques (commandes reçues, sans signalement ouvert)');
  for (const b of boutiques.filter((x) => x.disponible > 0)) {
    dire(
      `  ${b.shopId}  ${b.nom.padEnd(24)} ${ar(b.disponible).padStart(14)}  → ${b.mobileMoney ?? 'pas de numéro'}` +
        `   (en attente ${ar(b.enAttente)}, déjà versé ${ar(b.verse)})`,
    );
  }
  const dus = await paiement.argent.remboursementsDus(base);
  dire('\n— À rembourser aux acheteuses');
  for (const d of dus) {
    dire(
      `  ${d.userId}  ${(d.prenom ?? '—').padEnd(24)} ${ar(d.montant).padStart(14)}  → ${d.telephone ?? 'pas de numéro'}`,
    );
  }
  dire('');
}

async function main(): Promise<void> {
  if (commande === 'liste') return liste();
  const montant = Number(montantBrut);
  if ((commande === 'reverser' || commande === 'rembourser') && id && reference) {
    const r =
      commande === 'reverser'
        ? await paiement.argent.reverser(base, id, montant, reference)
        : await paiement.argent.rembourser(base, id, montant, reference);
    dire(r.deja ? 'Déjà inscrit sous cette référence : rien de plus.' : 'Inscrit.', r);
    return;
  }
  console.error(
    'Usage : argent liste | argent reverser <shopId> <montant> <référence> | argent rembourser <userId> <montant> <référence>',
  );
  process.exitCode = 2;
}

try {
  await main();
} catch (e) {
  if (e instanceof paiement.argent.RefusArgent) {
    console.error(`Refusé : ${e.message}`);
    process.exitCode = 1;
  } else {
    throw e;
  }
} finally {
  await fermerDb();
}
