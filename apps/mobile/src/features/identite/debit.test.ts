/** F0.14 — ce que le rendu doit tenir : refus neutre, aucun renvoi automatique */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ICI = fileURLToPath(new URL('.', import.meta.url));
const code = (chemin: string) =>
  readFileSync(join(ICI, chemin), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

describe('F0.14 — écran du code', () => {
  it('RD-8 — la carte de refus n’emprunte jamais la couleur d’une erreur', () => {
    const c = code('../../composants/champs.tsx');
    const carte = c.slice(
      c.indexOf('export function CarteAttente'),
      c.indexOf('export function AideSansCode'),
    );
    expect(carte).not.toMatch(/danger|IconeAlerte/);
    const styles = c.slice(c.indexOf('attente: {'), c.indexOf('sansCode: {'));
    expect(styles).not.toMatch(/danger/);
  });

  it('RD-6 — aucun renvoi automatique : resend n’est appelé que par un appui', () => {
    const c = code('ecrans/EcranConnexion.tsx');
    expect(c.match(/flow\.resend/g)).toHaveLength(1);
    expect(c).toContain('surAppui={flow.resend}');
  });

  it('un refus de débit ne s’affiche pas en MessageErreur', () => {
    expect(code('ecrans/EcranConnexion.tsx')).toContain(
      "error?.code === 'OTP_DEBIT_DEPASSE' ? null : error",
    );
  });
});
