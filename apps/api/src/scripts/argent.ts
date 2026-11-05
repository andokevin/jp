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
 * Lot R — les retraits demandés par les boutiques depuis l'application :
 *   pnpm --filter @jp/api argent retraits                          ceux à virer
 *   pnpm --filter @jp/api argent payer-retrait <id> <référence>    après le virement
 *   pnpm --filter @jp/api argent refuser-retrait <id> <motif…>     la boutique lit le motif
 *   pnpm --filter @jp/api argent rapprochement                     à comparer au solde du prestataire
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

async function retraits(): Promise<void> {
  const lignes = await paiement.retraits.aFaire(base);
  dire(
    `\n— Retraits à virer (${lignes.length}) — depuis l'espace du prestataire, puis payer-retrait`,
  );
  for (const r of lignes) {
    dire(
      `  ${r.id}  ${r.boutique.padEnd(24)} ${ar(r.montant).padStart(14)}  → ${r.msisdn}` +
        `   (demandé le ${r.demandeLe.toISOString().slice(0, 16).replace('T', ' ')})`,
    );
  }
  dire('');
}

async function rapprochement(): Promise<void> {
  const r = await paiement.retraits.rapprochement(base);
  dire('\n— Rapprochement (à comparer au solde affiché par le prestataire)');
  dire(
    `  Dû aux boutiques           ${ar(r.duBoutiques).padStart(14)}  (dont ${ar(r.enRetrait)} en retrait)`,
  );
  dire(`  Remboursements dus         ${ar(r.remboursementsDus).padStart(14)}`);
  dire(`  Le compte doit couvrir     ${ar(r.duBoutiques + r.remboursementsDus).padStart(14)}`);
  dire(`  Déjà versé aux boutiques   ${ar(r.dejaVerse).padStart(14)}`);
  dire(`  Commissions JP             ${ar(r.commissionsJp).padStart(14)}`);
  dire('');
}

async function main(): Promise<void> {
  if (commande === 'liste') return liste();
  if (commande === 'retraits') return retraits();
  if (commande === 'rapprochement') return rapprochement();
  if (commande === 'payer-retrait' && id && montantBrut) {
    // Ici, le troisième mot est la référence du virement.
    const r = await paiement.retraits.payer(base, id, montantBrut);
    dire(r.deja ? 'Déjà inscrit sous cette référence : rien de plus.' : 'Versé et inscrit.');
    return;
  }
  if (commande === 'refuser-retrait' && id && montantBrut) {
    const motif = process.argv.slice(4).join(' ');
    await paiement.retraits.refuser(base, id, motif);
    dire('Refusé : le montant est de nouveau disponible pour la boutique.');
    return;
  }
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
    'Usage : argent liste | reverser <shopId> <montant> <référence> | rembourser <userId> <montant> <référence>\n' +
      '        argent retraits | payer-retrait <id> <référence> | refuser-retrait <id> <motif…> | rapprochement',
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
