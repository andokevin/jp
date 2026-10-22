/** F6.3 / F6.4 — le signalement côté écran. Spec : docs/specs/F6.3-signalement.md §6 */
import { describe, expect, it } from 'vitest';
import { ApiRequestFailed } from '@jp/identite';

import { ClientLitige } from './api.js';
import { LIBELLES_LITIGE } from './libelles.js';
import {
  erreurLitige,
  lienSignalement,
  mentionDossier,
  saisieOuverture,
  signalable,
} from './vue.js';

const fr = LIBELLES_LITIGE.fr;
const ID = '01920000-0000-7000-8000-000000000042';

describe('F6.3 — le signalement (écran)', () => {
  it('RS-1 — signalable une fois le colis parti, et sans dossier ouvert', () => {
    expect(signalable({ status: 'paid', dispute: null })).toBe(false);
    expect(signalable({ status: 'shipped', dispute: null })).toBe(true);
    expect(signalable({ status: 'confirmed', dispute: { id: ID, status: 'open' } })).toBe(false);
    expect(signalable({ status: 'confirmed', dispute: { id: ID, status: 'resolved' } })).toBe(true);
  });

  it('le lien : « Il y a un problème » (acheteuse), le suivi d’un dossier (les deux), sinon rien', () => {
    expect(lienSignalement({ status: 'delivered', dispute: null }, fr, false)).toBe(
      'Il y a un problème',
    );
    expect(lienSignalement({ status: 'delivered', dispute: null }, fr, true)).toBeNull();
    expect(
      lienSignalement({ status: 'delivered', dispute: { id: ID, status: 'discussing' } }, fr, true),
    ).toBe('Signalement · En discussion');
    expect(lienSignalement({ status: 'preparing', dispute: null }, fr, false)).toBeNull();
  });

  it('la mention : ce que le dossier pèse, de chaque côté ; réglé : sa date', () => {
    const date = (iso: string) => iso.slice(0, 10);
    expect(mentionDossier({ countsInScore: true, role: 'buyer', resolvedAt: null }, fr, date)).toBe(
      fr.compteAcheteuse,
    );
    expect(mentionDossier({ countsInScore: true, role: 'shop', resolvedAt: null }, fr, date)).toBe(
      fr.compteBoutique,
    );
    expect(
      mentionDossier(
        { countsInScore: false, role: 'buyer', resolvedAt: '2026-10-21T10:00:00.000Z' },
        fr,
        date,
      ),
    ).toBe('Réglé le 2026-10-21.');
  });

  it('RB12, RS-7 — aucune phrase ne promet un remboursement ou un arbitrage par JP', () => {
    for (const langue of [LIBELLES_LITIGE.fr, LIBELLES_LITIGE.mg]) {
      const tout = JSON.stringify(langue).toLowerCase();
      expect(tout).not.toMatch(/jp (vous )?rembourse|arbitr|séquestre|garde l’argent|averin’i jp/);
    }
    // RS-7 — la boutique rembourse elle-même, et le fil le dit.
    expect(LIBELLES_LITIGE.fr.parLaBoutique).toBe(
      'Le remboursement est fait par la boutique, pas par JP.',
    );
  });

  it('la saisie : un motif et 10 caractères ; 4 photos au plus', () => {
    expect(saisieOuverture(null, 'Arrivée déchirée', [])).toBeNull();
    expect(saisieOuverture('damaged', 'court', [])).toBeNull();
    expect(saisieOuverture('damaged', '  Arrivée déchirée  ', ['a', 'b', 'c', 'd', 'e'])).toEqual({
      reason: 'damaged',
      description: 'Arrivée déchirée',
      photoIds: ['a', 'b', 'c', 'd'],
    });
    expect(
      erreurLitige(new ApiRequestFailed(409, { code: 'DOSSIER_DEJA_OUVERT', message: 'x' }), fr),
    ).toBe(fr.erreurs.DOSSIER_DEJA_OUVERT);
  });

  it('le client : aucun dossier → null ; ouvrir, écrire, régler avec la clé', async () => {
    const appels: [string, string, string | null][] = [];
    const vide = {
      id: ID,
      orderId: ID,
      number: '1042',
      status: 'open',
      reason: 'damaged',
      role: 'buyer',
      counterpart: { name: 'Miora' },
      countsInScore: true,
      openedAt: '2026-10-21T10:00:00.000Z',
      resolvedAt: null,
      messages: [],
    };
    let premier = true;
    const c = new ClientLitige({
      base: 'https://api.test',
      token: () => 'jeton',
      fetch: (async (url: string, init: RequestInit) => {
        const h = init.headers as Record<string, string>;
        appels.push([init.method ?? 'GET', url, h['Idempotency-Key'] ?? null]);
        if (premier) {
          premier = false;
          return new Response(JSON.stringify({ code: 'NOT_FOUND', message: 'x' }), { status: 404 });
        }
        return new Response(JSON.stringify(vide), { status: 200 });
      }) as unknown as typeof fetch,
    });
    expect(await c.lire(ID)).toBeNull();
    await c.ouvrir(ID, { reason: 'damaged', description: 'Arrivée déchirée', photoIds: [] }, 'k1');
    await c.ecrire(ID, { text: 'Bonjour', photoIds: [], proposition: false }, 'k2');
    await c.resoudre(ID, 'k3');
    expect(appels.map(([m, u, k]) => [m, u.replace('https://api.test', ''), k])).toEqual([
      ['GET', `/commandes/${ID}/signalement`, null],
      ['POST', `/commandes/${ID}/signalement`, 'k1'],
      ['POST', `/signalements/${ID}/messages`, 'k2'],
      ['POST', `/signalements/${ID}/resoudre`, 'k3'],
    ]);
  });
});

describe('F6.1 — l’avis (écran)', () => {
  it('les étoiles, le lien : « Donner mon avis » une fois reçue, l’avis donné ensuite', async () => {
    const { etoiles, lienAvis, saisieAvis } = await import('./vue.js');
    expect(etoiles(4)).toBe('★★★★☆');
    expect(lienAvis({ status: 'delivered', review: null }, fr)).toBeNull();
    expect(lienAvis({ status: 'confirmed', review: null }, fr)).toEqual({
      libelle: 'Donner mon avis',
      actif: true,
    });
    expect(lienAvis({ status: 'confirmed', review: { note: 3 } }, fr)).toEqual({
      libelle: 'Votre avis : ★★★☆☆',
      actif: false,
    });
    expect(saisieAvis(null, null, '')).toBeNull();
    expect(saisieAvis(5, 'true_to_size', '  Parfait  ')).toEqual({
      note: 5,
      sizeFit: 'true_to_size',
      text: 'Parfait',
    });
    expect(saisieAvis(4, null, '   ')).toEqual({ note: 4, sizeFit: null, text: null });
  });

  it('le client : POST /commandes/:id/avis avec la clé', async () => {
    const appels: [string, string, string | null][] = [];
    const c = new ClientLitige({
      base: 'https://api.test',
      token: () => 'jeton',
      fetch: (async (url: string, init: RequestInit) => {
        const h = init.headers as Record<string, string>;
        appels.push([init.method ?? 'GET', url, h['Idempotency-Key'] ?? null]);
        return new Response(
          JSON.stringify({
            id: ID,
            orderId: ID,
            note: 5,
            sizeFit: null,
            text: null,
            createdAt: '2026-10-21T10:00:00.000Z',
          }),
          { status: 201 },
        );
      }) as unknown as typeof fetch,
    });
    expect((await c.noter(ID, { note: 5, sizeFit: null, text: null }, 'k')).note).toBe(5);
    expect(appels).toEqual([['POST', `https://api.test/commandes/${ID}/avis`, 'k']]);
  });
});
