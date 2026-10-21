/** F4.1 (D1) — le client Papi, sans réseau : ce qu'il envoie, ce qu'il lit, ce qu'il refuse. */
import { describe, expect, it } from 'vitest';
import { clientPapi } from '../src/modules/paiement/papi.js';
import { LienEnConflit, PrestataireIndisponible } from '../src/modules/paiement/prestataire.js';

function faux(statut: number, corps: unknown) {
  const appels: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    appels.push({ url, init });
    return new Response(JSON.stringify(corps), { status: statut });
  }) as unknown as typeof fetch;
  return {
    appels,
    client: clientPapi({ cle: 'cle-test', urlBase: 'https://app.papi.mg', fetch: f }),
  };
}

const DEMANDE = {
  reference: 'JP-1042-1',
  montant: 53_000,
  client: 'Hanta',
  description: 'Commande #1042 — Miora',
  urlSucces: 'https://jp.mg/paiement/retour?issue=succes',
  urlEchec: 'https://jp.mg/paiement/retour?issue=echec',
  urlNotification: 'https://api.jp.mg/paiements/papi/notification',
  dureeHeures: 1,
  modeTest: false,
};

describe('F4.1 — client Papi', () => {
  it('création : POST /engine/api/payment-links, en-tête Token, corps attendu ; lien lu', async () => {
    const { appels, client } = faux(200, {
      data: {
        paymentLink: 'https://payment-form.papi.mg/jp/payments/abc',
        notificationToken: 'xyz789',
        linkExpirationDateTime: 1788281989011,
        amount: 53000.0,
      },
    });
    const lien = await client.creerLien(DEMANDE);
    expect(lien).toEqual({
      url: 'https://payment-form.papi.mg/jp/payments/abc',
      jetonNotification: 'xyz789',
      expireLe: new Date(1788281989011),
    });
    const [a] = appels;
    expect(a?.url).toBe('https://app.papi.mg/engine/api/payment-links');
    expect(a?.init.method).toBe('POST');
    expect((a?.init.headers as Record<string, string>)['Token']).toBe('cle-test');
    expect(JSON.parse(String(a?.init.body))).toMatchObject({
      amount: 53_000,
      reference: 'JP-1042-1',
      clientName: 'Hanta',
      validDuration: 1,
      isTestMode: false,
      notificationUrl: DEMANDE.urlNotification,
    });
  });

  it('relecture : GET par notre référence ; 404 → null', async () => {
    const lu = faux(200, {
      data: {
        linkStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        paymentMethod: 'MVOLA',
        amount: 53000.0,
        papiPaymentReference: 'c1f4a5b0-6f5e-4e1b-9f0e-2b7d8a9c3d21',
        notificationToken: 'xyz789',
        message: null,
        payerPhone: '+261340000000',
      },
    });
    const etat = await lu.client.relire('JP-1042-1');
    expect(lu.appels[0]?.url).toBe('https://app.papi.mg/engine/api/payment-links/JP-1042-1');
    expect(etat).toMatchObject({ lien: 'PAID', tentative: 'SUCCESS', montant: 53_000 });
    // D1 — le téléphone du payeur n'entre pas.
    expect(JSON.stringify(etat)).not.toContain('+261');
    expect(await faux(404, { error: {} }).client.relire('JP-0-0')).toBeNull();
  });

  it('409 → LienEnConflit ; 5xx ou réponse incomprise → PrestataireIndisponible', async () => {
    await expect(faux(409, {}).client.creerLien(DEMANDE)).rejects.toBeInstanceOf(LienEnConflit);
    await expect(faux(502, {}).client.creerLien(DEMANDE)).rejects.toBeInstanceOf(
      PrestataireIndisponible,
    );
    await expect(faux(200, { data: {} }).client.creerLien(DEMANDE)).rejects.toBeInstanceOf(
      PrestataireIndisponible,
    );
    await expect(
      faux(200, { data: { linkStatus: 'BIZARRE' } }).client.relire('x'),
    ).rejects.toBeInstanceOf(PrestataireIndisponible);
  });
});
