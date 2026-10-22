/** F3.9 — la boutique annule : logique pure de l'écran, et le client. */
import { describe, expect, it } from 'vitest';
import { order } from '@jp/contracts';

import { ClientCommande } from './api.js';
import {
  annulableBoutique,
  compteAnnulations,
  consequenceBoutique,
  phraseAnnulee,
  saisieBoutique,
} from './annulation-vue.js';
import { LIBELLES_COMMANDE } from './libelles.js';

const l = LIBELLES_COMMANDE.fr;
const A = '2026-10-22T10:00:00.000Z';

describe('F3.9 — annulation par la boutique (écran)', () => {
  it('proposée seulement pour une commande payée, pas encore partie', () => {
    for (const s of order.ORDER_STATUSES) {
      expect(annulableBoutique({ status: s }), s).toBe(
        ['paid', 'awaiting_threshold', 'preparing'].includes(s),
      );
    }
  });

  it('RB-3 — motif obligatoire ; « Autre » exige un texte', () => {
    expect(saisieBoutique(null, '')).toBeNull();
    expect(saisieBoutique('stock_epuise', '')).toEqual({ reason: 'stock_epuise' });
    expect(saisieBoutique('autre', '   ')).toBeNull();
    expect(saisieBoutique('autre', ' Tache ')).toEqual({ reason: 'autre', note: 'Tache' });
  });

  it('l’avertissement : seulement s’il y a eu des annulations', () => {
    expect(compteAnnulations({ cancelledByShop30d: 0, orders30d: 9 }, l)).toBeNull();
    const t = compteAnnulations({ cancelledByShop30d: 2, orders30d: 10 }, l);
    expect(t).toContain('2');
    expect(t).toContain('10');
    expect(t).toContain(l.avertissementScore);
  });

  it('la conséquence : JP rembourse l’acheteuse, l’article retourne en vente', () => {
    expect(consequenceBoutique({ totalAriary: 53_000 }, l)).toMatch(/53.000 Ar/);
  });

  it('la phrase, du point de vue de la boutique', () => {
    const parAcheteuse = {
      status: 'refunded' as const,
      totalAriary: 53_000,
      cancellation: { by: 'buyer' as const, reason: null, at: A },
    };
    expect(phraseAnnulee(parAcheteuse, l, 'boutique')).toMatch(
      /^L’acheteuse a annulé.*JP rembourse 53.000 Ar à l’acheteuse/,
    );
    const parBoutique = {
      ...parAcheteuse,
      cancellation: { ...parAcheteuse.cancellation, by: 'shop' as const },
    };
    expect(phraseAnnulee(parBoutique, l, 'boutique')).toMatch(/^Vous avez annulé/);
    expect(phraseAnnulee(parBoutique, l, 'acheteuse')).toMatch(/^La boutique a annulé/);
  });

  it('chaque motif de boutique a un libellé, dans les deux langues', () => {
    for (const langue of ['fr', 'mg'] as const) {
      for (const m of order.SHOP_CANCEL_REASONS) {
        expect(LIBELLES_COMMANDE[langue].motifsBoutique[m].length).toBeGreaterThan(0);
      }
    }
  });

  it('GET /boutique/commandes ; POST …/annuler avec motif, note et clé', async () => {
    const appels: { url: string; init: RequestInit }[] = [];
    const reponses = [
      new Response(JSON.stringify({ items: [], cancelledByShop30d: 0, orders30d: 0 }), {
        status: 200,
      }),
      new Response(JSON.stringify({ code: 'COMMANDE_EXPEDIEE', message: 'x' }), { status: 409 }),
    ];
    const c = new ClientCommande({
      base: 'https://api.test',
      token: () => 'jeton',
      fetch: (async (url: string, init: RequestInit) => {
        appels.push({ url, init });
        return reponses.shift()!;
      }) as unknown as typeof fetch,
    });
    expect((await c.listerBoutique()).items).toEqual([]);
    const id = '01920000-0000-7000-8000-000000000042';
    await expect(
      c.annulerBoutique(id, { reason: 'autre', note: 'Tache' }, 'cle-boutique-0001'),
    ).rejects.toThrow();
    expect(appels[1]?.url).toBe(`https://api.test/boutique/commandes/${id}/annuler`);
    expect(JSON.parse(String(appels[1]?.init.body))).toEqual({ reason: 'autre', note: 'Tache' });
  });
});
