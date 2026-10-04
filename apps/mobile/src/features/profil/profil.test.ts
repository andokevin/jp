/**
 * F0.5 — le profil acheteur, côté mobile
 *
 * Le mobile n'a pas de moteur de rendu de test *(voir `design/badge.test.ts`)*.
 * Le parcours est testé dans `@jp/identite` ; ici, ce que seul le mobile peut
 * vérifier : que `@jp/ui` et `@jp/contracts` disent la même chose (ce paquet
 * dépend des deux, eux pas l'un de l'autre), et les règles du design qui
 * vivent dans le rendu.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { profile } from '@jp/contracts';
import { PROFILE_LABELS } from '@jp/identite';
import { SWATCHES } from '@jp/ui';

import { nomSilhouette, POINTURES, rangees, SILHOUETTES } from './vue.js';

const ICI = fileURLToPath(new URL('.', import.meta.url));
const lire = (chemin: string) => readFileSync(join(ICI, chemin), 'utf8');
/** Le code sans ses commentaires. */
const code = (chemin: string) =>
  lire(chemin)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const RENDU = ['ecrans', 'composants'].flatMap((d) =>
  readdirSync(join(ICI, d)).map((f) => `${d}/${f}`),
);

describe('F0.5 — les listes partagées concordent', () => {
  it('chaque couleur du contrat a son échantillon, et aucune autre', () => {
    expect(Object.keys(SWATCHES).sort()).toEqual([...profile.COLORS].sort());
  });

  it('chaque silhouette du contrat a son dessin et sa lettre', () => {
    expect(Object.keys(SILHOUETTES).sort()).toEqual([...profile.MORPHOLOGIES].sort());
    expect(new Set(Object.values(SILHOUETTES).map((s) => s.lettre)).size).toBe(5);
  });

  it('les pointures : 34 à 48, trois rangées de cinq (design §2.2)', () => {
    expect(POINTURES[0]).toBe(profile.SHOE_SIZE_MIN);
    expect(POINTURES.at(-1)).toBe(profile.SHOE_SIZE_MAX);
    expect(rangees(POINTURES, 5).map((r) => r.length)).toEqual([5, 5, 5]);
    expect(rangees(profile.SIZE_BANDS, 4).map((r) => r.length)).toEqual([4, 4]);
  });

  it('le nom lu d’une silhouette porte le nom ET la lettre', () => {
    expect(nomSilhouette('fr', 'round')).toBe('Ronde, O');
    expect(nomSilhouette('mg', 'hourglass')).toContain('X');
  });
});

describe('F0.5 — les règles du design qui vivent dans le rendu', () => {
  it('la couleur n’est jamais le seul signe : chaque choix porte son état « coché »', () => {
    const c = code('composants/choix.tsx') + code('composants/silhouettes.tsx');
    const appuis = c.match(/<Pressable/g)?.length ?? 0;
    const etats = c.match(/accessibilityState=\{\{ checked:/g)?.length ?? 0;
    expect(appuis).toBeGreaterThan(0);
    expect(etats).toBe(appuis);
  });

  it('aucune couleur écrite en dur : elles viennent du thème ou de SWATCHES', () => {
    for (const f of RENDU) expect(code(f), f).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });

  it('aucun libellé du profil écrit en dur hors de PROFILE_LABELS', () => {
    const phrases = Object.values(PROFILE_LABELS.fr).filter(
      (v): v is string => typeof v === 'string' && v.length > 12,
    );
    for (const f of RENDU) {
      const c = code(f);
      for (const p of phrases) expect(c.includes(p), `${f} : « ${p} »`).toBe(false);
    }
  });

  it('l’échelle des tailles n’est jamais réécrite dans un écran : elle vient du contrat', () => {
    for (const f of RENDU) expect(code(f), f).not.toMatch(/'XXL'|'3XL'|\b48\b.*\b34\b/);
  });
});
