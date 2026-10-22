/** F3.8 — l'annulation côté écran, logique pure, et le client. */
import { describe, expect, it } from 'vitest';
import { order } from '@jp/contracts';
import { ApiRequestFailed } from '@jp/identite';

import { ClientCommande } from './api.js';
import { annulable, consequence, erreurAnnulation, phraseAnnulee } from './annulation-vue.js';
import { LIBELLES_COMMANDE } from './libelles.js';

const l = LIBELLES_COMMANDE.fr;
const A = '2026-10-22T10:00:00.000Z';

describe('F3.8 — annulation (écran)', () => {
  it('proposée jusqu’à la préparation, jamais une fois partie', () => {
    for (const s of order.ORDER_STATUSES) {
      expect(annulable({ status: s }), s).toBe(
        ['awaiting_payment', 'paid', 'awaiting_threshold', 'preparing'].includes(s),
      );
    }
  });

  it('RB7 — la conséquence avant l’appui : rien payé / JP rembourse le total', () => {
    expect(consequence({ status: 'awaiting_payment', totalAriary: 53_000 }, l)).toBe(
      l.annulerAvantPaiement,
    );
    expect(consequence({ status: 'paid', totalAriary: 53_000 }, l)).toMatch(/53.000 Ar/);
  });

  it('la phrase d’une commande annulée : qui, et le remboursement s’il y en a un', () => {
    expect(
      phraseAnnulee(
        {
          status: 'refunded',
          totalAriary: 53_000,
          cancellation: { by: 'buyer', reason: null, at: A },
        },
        l,
      ),
    ).toMatch(/^Vous avez annulé.*53.000 Ar/);
    expect(
      phraseAnnulee(
        {
          status: 'cancelled',
          totalAriary: 53_000,
          cancellation: { by: 'shop', reason: 'stock_epuise', at: A },
        },
        l,
      ),
    ).toBe(l.annuleeParBoutique);
    expect(phraseAnnulee({ status: 'paid', totalAriary: 1, cancellation: null }, l)).toBeNull();
  });

  it('expédiée entre-temps : la phrase dédiée', () => {
    const e = new ApiRequestFailed(409, { code: 'COMMANDE_EXPEDIEE', message: 'x' } as never);
    expect(erreurAnnulation(e, l)).toBe(l.dejaExpediee);
  });

  it('chaque motif a un libellé, dans les deux langues', () => {
    for (const langue of ['fr', 'mg'] as const) {
      for (const m of order.BUYER_CANCEL_REASONS) {
        expect(LIBELLES_COMMANDE[langue].motifs[m].length).toBeGreaterThan(0);
      }
    }
  });

  it('POST /commandes/:id/annuler avec la clé et le motif', async () => {
    const appels: { url: string; init: RequestInit }[] = [];
    const c = new ClientCommande({
      base: 'https://api.test',
      token: () => 'jeton',
      fetch: (async (url: string, init: RequestInit) => {
        appels.push({ url, init });
        return new Response(JSON.stringify({ code: 'COMMANDE_EXPEDIEE', message: 'x' }), {
          status: 409,
        });
      }) as unknown as typeof fetch,
    });
    const id = '01920000-0000-7000-8000-000000000042';
    await expect(c.annuler(id, { reason: 'trop_long' }, 'cle-annulation-1')).rejects.toBeInstanceOf(
      ApiRequestFailed,
    );
    expect(appels[0]?.url).toBe(`https://api.test/commandes/${id}/annuler`);
    expect(JSON.parse(String(appels[0]?.init.body))).toEqual({ reason: 'trop_long' });
  });
});
