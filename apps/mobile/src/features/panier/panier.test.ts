/** F3.1 / F3.2 — le panier côté écran, logique pure et client (spec §6). */
import { describe, expect, it } from 'vitest';
import type { address, cart } from '@jp/contracts';

import { ClientPanier } from './api.js';
import { LIBELLES_PANIER } from './libelles.js';
import {
  adresseChoisie,
  montant,
  expireesEntre,
  motifBlocage,
  nomAdresse,
  prochaineRelectureMs,
  texteConfirmations,
  texteLivraison,
  texteEstimation,
} from './panier-vue.js';

const fr = LIBELLES_PANIER.fr;
const id = () => crypto.randomUUID();
const ZONE = { id: id(), name: 'Tana centre' };

function ligne(o: { remainingS?: number | null; suspended?: boolean } = {}): cart.CartLine {
  return {
    reservation: {
      id: id(),
      variantId: id(),
      quantity: 1,
      status: 'active',
      origin: 'catalogue',
      expiresAt: new Date().toISOString(),
      remainingS: o.remainingS === undefined ? 600 : o.remainingS,
      position: null,
      suspended: o.suspended ?? false,
    },
    articleId: id(),
    name: 'Robe wax',
    thumbUrl: null,
    size: 'M',
    color: '',
    unitPriceAriary: 10_000,
    originalPriceAriary: null,
    lineTotalAriary: 10_000,
  };
}

function panier(
  groupes: { lines: cart.CartLine[]; delivery: cart.CartDelivery }[],
  total: number | null = 10_000,
): cart.Cart {
  return {
    addressId: null,
    groups: groupes.map((g) => ({
      shop: { id: id(), nom: 'B', slug: 'b', logoUrl: null, verifiee: true },
      lines: g.lines,
      subtotalAriary: 10_000,
      delivery: g.delivery,
      shippingDiscountAriary: 0,
      freeShippingFromAriary: null,
      tierDiscountAriary: 0,
      tierName: null,
      codeDiscountAriary: 0,
      totalAriary: total,
      shippingDelay: null,
      deliveredBy: null,
    })),
    lineCount: groupes.reduce((n, g) => n + g.lines.length, 0),
    subtotalAriary: 10_000,
    deliveryAriary: total === null ? null : 0,
    shippingDiscountAriary: 0,
    totalAriary: total,
    payments: groupes.length,
  };
}

const livrable = (amountAriary: number, transitDays = 1): cart.CartDelivery => ({
  status: 'livrable',
  zone: ZONE,
  amountAriary,
  transitDays,
});

function adresse(label: string): address.Address {
  return {
    id: id(),
    label,
    neighborhood: 'Isoraka',
    landmarks: null,
    recipientPhone: null,
    createdAt: new Date().toISOString(),
  };
}

describe('adresse des frais', () => {
  it('la choisie si elle est au carnet, sinon la plus récente, sinon aucune', () => {
    const a = adresse('Maison');
    const b = adresse('Travail');
    expect(adresseChoisie([a, b], b.id)).toBe(b);
    expect(adresseChoisie([a, b], id())).toBe(a);
    expect(adresseChoisie([a, b], null)).toBe(a);
    expect(adresseChoisie([], null)).toBeNull();
  });

  it('un libellé vide se dit « Adresse »', () => {
    expect(nomAdresse(adresse('Maison'), fr)).toBe('Maison · Isoraka');
    expect(nomAdresse(adresse('  '), fr)).toBe('Adresse · Isoraka');
  });
});

describe('texteLivraison', () => {
  it('montant et délai, offerte, pas ici, à choisir', () => {
    expect(texteLivraison(livrable(5_000, 3), fr)).toEqual({
      texte: 'Livraison · 3 jours',
      montant: `${montant(5_000)} Ar`,
      alerte: false,
    });
    expect(texteLivraison(livrable(0), fr).texte).toBe('Livraison offerte · 1 jour');
    expect(texteLivraison({ status: 'nonLivrable', zone: ZONE }, fr)).toEqual({
      texte: 'Ne livre pas ici (Tana centre)',
      montant: '—',
      alerte: true,
    });
    expect(texteLivraison({ status: 'sansAdresse' }, fr).montant).toBe('à choisir');
  });
});

describe('motifBlocage et confirmations', () => {
  it('vide, pas livré, sans adresse, rien', () => {
    expect(motifBlocage(panier([]))).toBe('vide');
    expect(
      motifBlocage(
        panier([{ lines: [ligne()], delivery: { status: 'nonLivrable', zone: ZONE } }], null),
      ),
    ).toBe('nonLivrable');
    expect(
      motifBlocage(panier([{ lines: [ligne()], delivery: { status: 'sansAdresse' } }], null)),
    ).toBe('sansAdresse');
    expect(motifBlocage(panier([{ lines: [ligne()], delivery: livrable(0) }]))).toBeNull();
  });

  it('DP-11 — une confirmation par boutique', () => {
    expect(texteConfirmations(0, fr)).toBeNull();
    expect(texteConfirmations(1, fr)).toBe('Un seul paiement à confirmer.');
    expect(texteConfirmations(3, fr)).toBe('3 paiements à confirmer, un par boutique.');
  });
});

describe('prochaineRelectureMs', () => {
  it('la plus proche échéance qui court ; une suspendue ne court pas', () => {
    const p = panier([
      {
        lines: [ligne({ remainingS: 300 }), ligne({ remainingS: 40, suspended: true })],
        delivery: livrable(0),
      },
      { lines: [ligne({ remainingS: 120 })], delivery: livrable(0) },
    ]);
    expect(prochaineRelectureMs(p)).toBe(120_500);
    expect(
      prochaineRelectureMs(
        panier([{ lines: [ligne({ suspended: true })], delivery: livrable(0) }]),
      ),
    ).toBeNull();
  });
});

describe('expireesEntre', () => {
  it('partie au bout de son temps : expirée ; retirée, suspendue ou partie avant l’heure : non', () => {
    const auBout = ligne({ remainingS: 60 });
    const retiree = ligne({ remainingS: 60 });
    const tot = ligne({ remainingS: 600 });
    const suspendue = ligne({ remainingS: 60, suspended: true });
    const reste = ligne({ remainingS: 900 });
    const avant = panier([
      { lines: [auBout, retiree, tot, suspendue, reste], delivery: livrable(0) },
    ]);
    const apres = panier([{ lines: [reste], delivery: livrable(0) }]);
    const x = expireesEntre(avant, apres, new Set([retiree.reservation.id]), 60.4);
    expect(x).toEqual([
      {
        reservationId: auBout.reservation.id,
        articleId: auBout.articleId,
        variantId: auBout.reservation.variantId,
        quantite: 1,
        nom: 'Robe wax',
      },
    ]);
    expect(expireesEntre(null, apres, new Set(), 60)).toEqual([]);
  });
});

describe('ClientPanier', () => {
  it('lit le panier avec l’adresse et le jeton ; retire par DELETE /reservations/:id', async () => {
    const appels: { url: string; init: RequestInit }[] = [];
    const vide = panier([]);
    const client = new ClientPanier({
      base: 'https://api.test',
      language: 'fr',
      token: () => 'jeton',
      fetch: async (url, init) => {
        appels.push({ url: String(url), init: init ?? {} });
        return new Response(JSON.stringify(vide), { status: 200 });
      },
    });
    const adresseId = id();
    expect(await client.lire(adresseId)).toEqual(vide);
    await client.retirer('r1');
    expect(appels[0]!.url).toBe(`https://api.test/panier?adresse=${adresseId}`);
    expect((appels[0]!.init.headers as Record<string, string>)['Authorization']).toBe(
      'Bearer jeton',
    );
    expect(appels[1]).toMatchObject({
      url: 'https://api.test/reservations/r1',
      init: { method: 'DELETE' },
    });
  });

  it('sans réseau : Offline', async () => {
    const client = new ClientPanier({
      base: 'https://api.test',
      token: () => null,
      fetch: async () => {
        throw new TypeError('réseau');
      },
    });
    await expect(client.lire(null)).rejects.toMatchObject({ name: 'Offline' });
  });
});

describe('F5.9 — « Livré vers le » (RD-3)', () => {
  const fr = LIBELLES_PANIER.fr;
  const livrable = {
    status: 'livrable',
    zone: { id: '01920000-0000-7000-8000-00000000d001', name: 'Tana centre' },
    amountAriary: 3_000,
    transitDays: 1,
  } as const;

  it('mesuré : la date et la décomposition', () => {
    expect(
      texteEstimation(
        {
          shippingDelay: { hours: 40, days: 2, source: 'measured', sample: 8 },
          deliveredBy: '2026-08-16',
          delivery: livrable,
        },
        fr,
      ),
    ).toBe('Livré vers le 16 août (préparation 2 j + transport 1 j)');
  });

  it('déclaré : dit comme tel ; sans adresse : rien ; sans délai : pas encore connu', () => {
    expect(
      texteEstimation(
        {
          shippingDelay: { hours: 72, days: 3, source: 'declared', sample: 0 },
          deliveredBy: '2026-10-25',
          delivery: livrable,
        },
        fr,
      ),
    ).toBe(
      'Livré vers le 25 oct. (préparation 3 j + transport 1 j, délai annoncé par la boutique)',
    );
    expect(
      texteEstimation(
        {
          shippingDelay: { hours: 72, days: 3, source: 'declared', sample: 0 },
          deliveredBy: null,
          delivery: { status: 'sansAdresse' },
        },
        fr,
      ),
    ).toBeNull();
    expect(
      texteEstimation({ shippingDelay: null, deliveredBy: null, delivery: livrable }, fr),
    ).toBe(fr.delaiInconnu);
  });
});
