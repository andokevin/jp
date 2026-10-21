/** F4.1 — le bloc paiement de « Ma commande », logique pure, et le client. */
import { describe, expect, it } from 'vitest';
import { ApiRequestFailed, Offline } from '@jp/identite';
import type { payment } from '@jp/contracts';

import { ClientCommande } from './api.js';
import { LIBELLES_COMMANDE } from './libelles.js';
import { boutonPaiement, erreurPaiement, etapePaiement, phrasePaiement } from './paiement-vue.js';

const l = LIBELLES_COMMANDE.fr;
const P = (o: Partial<payment.PaymentView> = {}): payment.PaymentView => ({
  paymentId: '01920000-0000-7000-8000-000000000001',
  status: 'awaiting_operator',
  orderStatus: 'awaiting_payment',
  amountAriary: 53_000,
  paymentUrl: 'https://payment-form.papi.mg/jp/payments/x',
  expiresAt: null,
  method: null,
  message: null,
  ...o,
});
const attente = { status: 'awaiting_payment' as const };

describe('F4.1 — l’étape de paiement', () => {
  it('jamais tenté : « Payer · 53 000 Ar » et la phrase Papi', () => {
    const e = etapePaiement(attente, null, false);
    expect(e).toBe('aPayer');
    expect(boutonPaiement(e, 53_000, l)).toMatch(/^Payer · 53.000 Ar$/);
    expect(phrasePaiement(e, null, l)).toContain('Papi');
  });

  it('lien ouvert ; revenue de la page : « en cours de confirmation »', () => {
    expect(etapePaiement(attente, P(), false)).toBe('lienOuvert');
    expect(etapePaiement(attente, P(), true)).toBe('enConfirmation');
    expect(phrasePaiement('enConfirmation', P(), l)).toBe(l.enConfirmation);
  });

  it('refus du payeur : le motif, et « Reprendre le paiement »', () => {
    const p = P({ message: 'Solde insuffisant' });
    const e = etapePaiement(attente, p, true);
    expect(e).toBe('refuse');
    expect(phrasePaiement(e, p, l)).toContain('Solde insuffisant');
    expect(boutonPaiement(e, 1, l)).toBe(l.reprendrePaiement);
  });

  it('lien expiré → « Payer à nouveau » ; tentative échouée → payer', () => {
    expect(etapePaiement(attente, P({ status: 'expired', paymentUrl: null }), true)).toBe('expire');
    expect(boutonPaiement('expire', 1, l)).toBe(l.payerANouveau);
    expect(etapePaiement(attente, P({ status: 'failed', paymentUrl: null }), true)).toBe('aPayer');
  });

  it('payée : plus de bouton ; annulée après paiement : remboursement dû', () => {
    expect(etapePaiement({ status: 'paid' }, P({ status: 'confirmed' }), true)).toBe('paye');
    expect(boutonPaiement('paye', 1, l)).toBeNull();
    expect(etapePaiement({ status: 'cancelled' }, P({ status: 'confirmed' }), true)).toBe(
      'rembourse',
    );
    expect(etapePaiement({ status: 'cancelled' }, null, false)).toBe('aucune');
    expect(etapePaiement({ status: 'shipped' }, P({ status: 'confirmed' }), false)).toBe('aucune');
  });

  it('les refus du serveur, dits', () => {
    const refus = (code: string) => new ApiRequestFailed(409, { code, message: 'x' } as never);
    expect(erreurPaiement(refus('RESERVATION_EXPIREE'), l)).toBe(l.reservationExpiree);
    expect(erreurPaiement(refus('PAIEMENT_INDISPONIBLE'), l)).toBe(l.paiementIndisponible);
    expect(erreurPaiement(new Offline('x'), l)).toBe(l.horsLigne);
  });

  it('jamais « gardé par JP » ni « directement » (DP-07 amendé)', () => {
    expect(JSON.stringify(LIBELLES_COMMANDE).toLowerCase()).not.toMatch(
      /gard[ée] par jp|directement/,
    );
  });
});

describe('F4.1 — ClientCommande', () => {
  it('POST /commandes/:id/paiement avec la clé ; GET 404 → null', async () => {
    const appels: { url: string; init: RequestInit }[] = [];
    const reponses = [
      new Response(JSON.stringify(P()), { status: 200 }),
      new Response(JSON.stringify({ code: 'INTROUVABLE', message: 'x' }), { status: 404 }),
    ];
    const c = new ClientCommande({
      base: 'https://api.test',
      token: () => 'jeton',
      fetch: (async (url: string, init: RequestInit) => {
        appels.push({ url, init });
        return reponses.shift()!;
      }) as unknown as typeof fetch,
    });
    const id = '01920000-0000-7000-8000-000000000042';
    expect((await c.payer(id, 'cle-1')).status).toBe('awaiting_operator');
    expect(appels[0]?.url).toBe(`https://api.test/commandes/${id}/paiement`);
    expect((appels[0]?.init.headers as Record<string, string>)['Idempotency-Key']).toBe('cle-1');
    expect(await c.paiement(id)).toBeNull();
  });
});
