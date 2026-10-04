/**
 * F0.10 — ce qui peut casser sans bruit dans le rendu de l'invité
 *
 * Même méthode que `reglages.test.ts` : pas de moteur de rendu, donc les
 * règles du DESIGN qui vivent dans le JSX sont vérifiées sur la source.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GUEST_LABELS } from '@jp/identite';

const ICI = fileURLToPath(new URL('.', import.meta.url));
const lire = (chemin: string) => readFileSync(join(ICI, chemin), 'utf8');
const code = (chemin: string) =>
  lire(chemin)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const ECRANS = ['ecrans', 'composants'].flatMap((d) =>
  readdirSync(join(ICI, d)).map((f) => `${d}/${f}`),
);

describe('F0.10 — l’invité', () => {
  it('le bandeau n’a pas de croix : c’est la seule porte vers le compte (design §3.1)', () => {
    const c = code('composants/BandeauInvite.tsx');
    expect(c).not.toMatch(/IconeCroix|surFermer|onDismiss/);
    expect(c).toContain('accessibilityRole="link"');
  });

  it('l’accueil invité ne fait aucune requête (RI-2)', () => {
    const c = code('ecrans/AccueilInvite.tsx');
    expect(c).not.toMatch(/fetch|Client\(|useEffect/);
  });

  it('l’accueil invité ne propose ni « Mon compte » ni « Mon profil »', () => {
    const c = code('ecrans/AccueilInvite.tsx');
    expect(c).not.toMatch(/ACCOUNT_LABELS|PROFILE_LABELS|\/compte|\/profil/);
  });

  it('la ligne sous « Je prends » ne s’affiche qu’à l’invité', () => {
    expect(code('composants/IndicationJePrends.tsx')).toContain('if (!props.invite) return null;');
  });

  it('aucun libellé de l’invité n’est écrit en dur hors de GUEST_LABELS', () => {
    const libelles = [...Object.values(GUEST_LABELS.fr), ...Object.values(GUEST_LABELS.mg)];
    for (const f of ECRANS) for (const l of libelles) expect(code(f)).not.toContain(l);
  });

  it('la route « / » ouvre en invité sans session, et joint le jeton au code (RI-1, RI-4)', () => {
    const racine = code('../../../app/index.tsx');
    expect(racine).toContain("else if (suite.motif === 'aucune') setVue({ quoi: 'invite' });");
    expect(racine).toContain('guestToken={lireJetonInvite}');
    expect(racine).toContain('onCodeVerified={surCodeVerifie}');
    expect(racine).toContain('session.guestReservationsAttached');
  });

  it('le jeton invité est au trousseau, jamais au magasin ordinaire (D1)', () => {
    const noyau = code('../../noyau/invite.ts');
    expect(noyau).toMatch(/trousseau\.ecrire\(CLES\.inviteJeton/);
    expect(noyau).not.toMatch(/magasin\.ecrire\(CLES\.inviteJeton/);
  });
});
