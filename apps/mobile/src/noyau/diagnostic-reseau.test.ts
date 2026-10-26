import { describe, expect, it } from 'vitest';

import { envelopperFetch, type Journal } from './diagnostic-reseau.js';

function journal() {
  const lignes: { niveau: 'info' | 'alerte'; m: unknown[] }[] = [];
  const j: Journal = {
    info: (...m) => lignes.push({ niveau: 'info', m }),
    alerte: (...m) => lignes.push({ niveau: 'alerte', m }),
  };
  return { j, lignes };
}

describe('envelopperFetch', () => {
  it('un échec réseau : le départ, puis l’échec avec sa raison ; l’erreur est relancée', async () => {
    const { j, lignes } = journal();
    const f = envelopperFetch(async () => {
      throw new TypeError('Network request failed');
    }, j);
    await expect(f('https://api.test/v1/x', { method: 'POST' })).rejects.toThrow(
      'Network request failed',
    );
    expect(lignes).toEqual([
      { niveau: 'info', m: ['[dev] →', 'POST', 'https://api.test/v1/x'] },
      {
        niveau: 'alerte',
        m: [
          '[dev] requête impossible :',
          'POST',
          'https://api.test/v1/x',
          '—',
          'Network request failed',
        ],
      },
    ]);
  });

  it('une réponse : rendue telle quelle, son statut écrit — en alerte si erreur', async () => {
    const { j, lignes } = journal();
    const statut = { valeur: 404 };
    const f = envelopperFetch(async () => new Response('{}', { status: statut.valeur }), j);
    expect((await f(new URL('https://api.test/v1/y'))).status).toBe(404);
    statut.valeur = 200;
    await f('https://api.test/v1/z');
    expect(lignes.map((l) => l.niveau)).toEqual(['info', 'alerte', 'info', 'info']);
    expect(lignes[1]!.m).toEqual(['[dev] ←', 404, 'GET', 'https://api.test/v1/y']);
    expect(lignes[3]!.m).toEqual(['[dev] ←', 200, 'GET', 'https://api.test/v1/z']);
  });
});
