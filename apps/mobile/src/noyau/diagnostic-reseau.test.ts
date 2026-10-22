import { describe, expect, it } from 'vitest';

import { envelopperFetch } from './diagnostic-reseau.js';

describe('envelopperFetch', () => {
  it('un échec réseau : écrit avec la méthode, l’adresse et la raison, puis relancé', async () => {
    const ecrits: unknown[][] = [];
    const f = envelopperFetch(
      async () => {
        throw new TypeError('Network request failed');
      },
      (...m) => ecrits.push(m),
    );
    await expect(f('https://api.test/v1/x', { method: 'POST' })).rejects.toThrow(
      'Network request failed',
    );
    expect(ecrits).toEqual([
      [
        '[dev] requête impossible :',
        'POST',
        'https://api.test/v1/x',
        '—',
        'Network request failed',
      ],
    ]);
  });

  it('une réponse en erreur : écrite avec son statut et rendue telle quelle ; une réussite : rien', async () => {
    const ecrits: unknown[][] = [];
    const statut = { valeur: 404 };
    const f = envelopperFetch(
      async () => new Response('{}', { status: statut.valeur }),
      (...m) => ecrits.push(m),
    );
    expect((await f(new URL('https://api.test/v1/y'))).status).toBe(404);
    statut.valeur = 200;
    await f('https://api.test/v1/z');
    expect(ecrits).toEqual([['[dev] réponse', 404, ':', 'GET', 'https://api.test/v1/y']]);
  });
});
