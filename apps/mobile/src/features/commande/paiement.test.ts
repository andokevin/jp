/** F4.1 — le bloc paiement de « Ma commande », logique pure, et le client. */
import { describe, expect, it } from 'vitest';
import { ApiRequestFailed, Offline } from '@jp/identite';
import type { payment } from '@jp/contracts';

import { ClientCommande } from './api.js';
import { LIBELLES_COMMANDE } from './libelles.js';
import {
  boutonPaiement,
  erreurPaiement,
  etapePaiement,
  mvolaPropose,
  phrasePaiement,
} from './paiement-vue.js';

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
  provider: null,
  nextAction: null,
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

describe('Lot P — MVola dans l’application (C4M)', () => {
  const mvola = P({ provider: 'c4m', nextAction: 'confirm_on_phone', paymentUrl: null });

  it('la demande est sur le téléphone : on attend, sans bouton', () => {
    const e = etapePaiement(attente, mvola, false);
    expect(e).toBe('confirmerTelephone');
    expect(boutonPaiement(e, 53_000, l)).toBeNull();
    expect(phrasePaiement(e, mvola, l)).toContain('code secret MVola');
  });

  it('refusée chez MVola : le motif, et on peut repayer', () => {
    const e = etapePaiement(
      attente,
      P({ ...mvola, status: 'expired', message: 'Solde insuffisant' }),
      false,
    );
    expect(e).toBe('expire');
    expect(mvolaPropose(e, true)).toBe(true);
  });

  it('« Payer avec MVola » : seulement si C4M est là, et s’il y a quelque chose à payer', () => {
    expect(mvolaPropose('aPayer', true)).toBe(true);
    expect(mvolaPropose('aPayer', false)).toBe(false);
    expect(mvolaPropose('confirmerTelephone', true)).toBe(false);
    expect(mvolaPropose('paye', true)).toBe(false);
  });

  it('le refus du serveur est dit avec son message', () => {
    const e = new ApiRequestFailed(409, {
      code: 'PAIEMENT_EN_COURS',
      message: 'Un paiement est déjà en cours.',
    });
    expect(erreurPaiement(e, l)).toBe('Un paiement est déjà en cours.');
  });

  it('le client envoie le choix et lit les moyens', async () => {
    const appels: { url: string; init: RequestInit }[] = [];
    const faux = (async (url: string, init: RequestInit) => {
      appels.push({ url, init });
      return new Response(
        JSON.stringify(url.endsWith('/paiements/moyens') ? { papi: true, c4mMvola: true } : mvola),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const c = new ClientCommande({ base: 'https://api.test', token: () => 't', fetch: faux });
    expect(await c.moyens()).toEqual({ papi: true, c4mMvola: true });
    const v = await c.payer('id-1', 'cle-1', { provider: 'c4m', phone: '0341234567' });
    expect(v.nextAction).toBe('confirm_on_phone');
    expect(JSON.parse(appels[1]!.init.body as string)).toEqual({
      provider: 'c4m',
      phone: '0341234567',
    });
    // Sans choix : sans corps, comme avant (Papi).
    await c.payer('id-1', 'cle-2');
    expect(appels[2]!.init.body).toBeUndefined();
  });
});
