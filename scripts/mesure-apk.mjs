#!/usr/bin/env node
/**
 * mesure-apk.mjs — l'APK tient-il son budget ? (F13.1, contrainte C1)
 *
 * Usage : node scripts/mesure-apk.mjs chemin/vers/jp.apk [budget-en-Mo]
 *
 * Le budget vient de l'argument, sinon de `APK_BUDGET_MO`, sinon 25 Mo (la
 * proposition du plan, à confirmer en J0). Sort en code 1 au-dessus : un
 * dépassement est un défaut bloquant, pas une remarque.
 */
import { statSync } from 'node:fs';

const [chemin, budgetArg] = process.argv.slice(2);
if (!chemin) {
  console.error('Usage : node scripts/mesure-apk.mjs chemin/vers/jp.apk [budget-en-Mo]');
  process.exit(2);
}
const budgetMo = Number(budgetArg ?? process.env['APK_BUDGET_MO'] ?? 25);
if (!(budgetMo > 0)) {
  console.error(`Budget invalide : ${budgetArg ?? process.env['APK_BUDGET_MO']}`);
  process.exit(2);
}

const octets = statSync(chemin).size;
const mo = octets / (1024 * 1024);
const ligne = `APK ${mo.toFixed(1)} Mo pour un budget de ${budgetMo} Mo`;
if (mo > budgetMo) {
  console.error(`✗ ${ligne} — dépassement de ${(mo - budgetMo).toFixed(1)} Mo.`);
  process.exit(1);
}
console.warn(`✓ ${ligne}.`);
