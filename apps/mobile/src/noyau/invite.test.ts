/** F0.10 — l'invité sur l'appareil : quel magasin, quelle durée, une seule reprise */
import { describe, expect, it } from 'vitest';
import { GUEST_TOKEN_MIN_REMAINING_MS } from '@jp/identite';

import { CLES, type Magasin } from './magasin.js';
import {
  jetonInviteRange,
  jetonPourReserver,
  memoriserIntention,
  oublierJetonInvite,
  reprendreIntention,
} from './invite.js';

function magasin(): Magasin & { readonly contenu: Map<string, string> } {
  const contenu = new Map<string, string>();
  return {
    contenu,
    async lire(c) {
      return contenu.get(c) ?? null;
    },
    async ecrire(c, v) {
      contenu.set(c, v);
    },
    async effacer(c) {
      contenu.delete(c);
    },
  };
}

const T = 1_800_000_000_000;
const JETON = 'j'.repeat(43);

describe('F0.10 — le jeton pour « Je prends » (RI-2)', () => {
  it('rien de rangé : il est créé, rangé, et rendu', async () => {
    const t = magasin();
    let appels = 0;
    const client = {
      create: async () => {
        appels += 1;
        return { token: JETON, expiresAt: T + 86_400_000 };
      },
    };
    expect(await jetonPourReserver(t, client, T)).toBe(JETON);
    expect(appels).toBe(1);
    expect(await jetonInviteRange(t)).toEqual({ token: JETON, expiresAt: T + 86_400_000 });
    // Au second « Je prends », le même : pas de nouvelle session sur le serveur.
    expect(await jetonPourReserver(t, client, T + 1000)).toBe(JETON);
    expect(appels).toBe(1);
  });

  it('deux « Je prends » simultanés : une seule session créée', async () => {
    const t = magasin();
    let appels = 0;
    const client = {
      create: async () => {
        appels += 1;
        await new Promise((r) => setTimeout(r, 5));
        return { token: JETON, expiresAt: T + 86_400_000 };
      },
    };
    const [a, b] = await Promise.all([
      jetonPourReserver(t, client, T),
      jetonPourReserver(t, client, T),
    ]);
    expect([a, b]).toEqual([JETON, JETON]);
    expect(appels).toBe(1);
  });

  it('un jeton trop près de son échéance est remplacé', async () => {
    const t = magasin();
    await t.ecrire(
      CLES.inviteJeton,
      JSON.stringify({ token: 'v'.repeat(43), expiresAt: T + GUEST_TOKEN_MIN_REMAINING_MS - 1 }),
    );
    const neuf = await jetonPourReserver(
      t,
      { create: async () => ({ token: JETON, expiresAt: T + 86_400_000 }) },
      T,
    );
    expect(neuf).toBe(JETON);
  });

  it('un échec de création remonte : le « Je prends » doit le dire', async () => {
    const t = magasin();
    await expect(
      jetonPourReserver(
        t,
        {
          create: async () => {
            throw new Error('hors ligne');
          },
        },
        T,
      ),
    ).rejects.toThrow('hors ligne');
    expect(await jetonInviteRange(t)).toBeNull();
  });

  it('s’oublie', async () => {
    const t = magasin();
    await t.ecrire(CLES.inviteJeton, JSON.stringify({ token: JETON, expiresAt: T }));
    await oublierJetonInvite(t);
    expect(t.contenu.has(CLES.inviteJeton)).toBe(false);
  });
});

describe('F0.10 — l’intention (RI-7)', () => {
  const entree = { path: '/article/robe', articleId: 'robe', variantId: 'v-m', quantity: 1 };

  it('reprise une fois, puis effacée', async () => {
    const m = magasin();
    expect(await memoriserIntention(m, entree, T)).toBe(true);
    expect(await reprendreIntention(m, T + 1000, 1)).toEqual({
      pathname: '/article/robe',
      params: { article: 'robe', variante: 'v-m', quantite: '1' },
    });
    expect(await reprendreIntention(m, T + 2000, 1)).toBeNull();
  });

  it('aucune réservation reprise : pas de retour sur la fiche, intention effacée', async () => {
    const m = magasin();
    await memoriserIntention(m, entree, T);
    expect(await reprendreIntention(m, T + 1000, 0)).toBeNull();
    expect(m.contenu.has(CLES.inviteIntention)).toBe(false);
  });

  it('trop vieille : rien, et effacée quand même', async () => {
    const m = magasin();
    await memoriserIntention(m, entree, T);
    expect(await reprendreIntention(m, T + 31 * 60_000, 1)).toBeNull();
    expect(m.contenu.has(CLES.inviteIntention)).toBe(false);
  });

  it('une intention impossible n’est pas rangée', async () => {
    const m = magasin();
    expect(await memoriserIntention(m, { ...entree, quantity: 0 }, T)).toBe(false);
    expect(m.contenu.size).toBe(0);
  });
});
