/** F0.3 — ce que le rendu doit tenir, et le dossier rangé sur l'appareil */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RECOVERY_LABELS } from '@jp/identite';

import type { Magasin } from '../../noyau/magasin.js';
import { lireDossier, oublierDossier, rangerDossier } from '../../noyau/dossier.js';

const ICI = fileURLToPath(new URL('.', import.meta.url));
const code = (chemin: string) =>
  readFileSync(join(ICI, chemin), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const ECRANS = readdirSync(join(ICI, 'ecrans')).map((f) => `ecrans/${f}`);

describe('F0.3 — écrans', () => {
  it('le refus n’est pas un message d’erreur, et l’absence de recours est dite (DP-05)', () => {
    const c = code('ecrans/EcranDossier.tsx');
    const refus = c.slice(
      c.indexOf("etat?.status === 'rejected'"),
      c.indexOf("etat?.status === 'expired'"),
    );
    expect(refus).not.toContain('MessageErreur');
    expect(refus).toContain('t.noAppeal');
  });

  it('aucun libellé de la récupération écrit en dur', () => {
    const libelles = [...Object.values(RECOVERY_LABELS.fr), ...Object.values(RECOVERY_LABELS.mg)];
    for (const f of ECRANS) for (const l of libelles) expect(code(f)).not.toContain(l);
  });

  it('la règle de ce qui part vient de @jp/identite', () => {
    expect(code('ecrans/EcranRecuperation.tsx')).toContain('toRecoveryRequest(f)');
  });
});

function magasin(): Magasin {
  const m = new Map<string, string>();
  return {
    lire: async (c) => m.get(c) ?? null,
    ecrire: async (c, v) => void m.set(c, v),
    effacer: async (c) => void m.delete(c),
  };
}

describe('F0.3 — le dossier rangé', () => {
  it('se range, se relit, s’oublie ; un numéro mal formé est ignoré', async () => {
    const m = magasin();
    expect(await lireDossier(m)).toBeNull();
    await rangerDossier(m, { numero: 'REC-AAAAAAAA', nouvelleAdresse: 'a@jp.mg' });
    expect(await lireDossier(m)).toEqual({ numero: 'REC-AAAAAAAA', nouvelleAdresse: 'a@jp.mg' });
    await oublierDossier(m);
    expect(await lireDossier(m)).toBeNull();
    await rangerDossier(m, { numero: 'faux', nouvelleAdresse: 'a@jp.mg' });
    expect(await lireDossier(m)).toBeNull();
  });
});
