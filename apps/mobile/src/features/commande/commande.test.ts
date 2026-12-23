/** F3.7 — la commande côté écran : logique pure et client (spec §6). */
import { describe, expect, it } from 'vitest';
import { order } from '@jp/contracts';

import { ClientCommande } from './api.js';
import { montant, resume, texteAnnonce, texteFrais, texteLigne } from './commande-vue.js';
import { LIBELLES_COMMANDE } from './libelles.js';

const fr = LIBELLES_COMMANDE.fr;
const id = () => crypto.randomUUID();

function ligne(name: string, size = 'M', quantity = 1): order.OrderLine {
  return {
    id: id(),
    articleId: id(),
    name,
    thumbUrl: null,
    size,
    color: '',
    quantity,
    unitPriceAriary: 25_000,
    lineTotalAriary: 25_000 * quantity,
    lineDiscountAriary: 0,
  };
}

function commande(lines: order.OrderLine[]): order.Order {
  return {
    id: id(),
    number: '1042',
    status: 'awaiting_payment',
    origin: 'catalogue',
    shop: { id: id(), nom: 'Miora', slug: 'miora', logoUrl: null, verifiee: true },
    lines,
    subtotalAriary: 50_000,
    shippingFeeAriary: 3_000,
    totalAriary: 53_000,
    shippingDiscountAriary: 0,
    tierDiscountAriary: 0,
    codeDiscountAriary: 0,
    referralDiscountAriary: 0,
    creditAriary: 0,
    addressId: id(),
    createdAt: new Date().toISOString(),
    cancellation: null,
    timeline: [],
    shippingMethod: null,
    announcedDeliveryBy: null,
    review: null,
    dispute: null,
  };
}

describe('commande-vue', () => {
  it('le numéro se dit « #1042 »', () => {
    expect(order.formatNumero('1042')).toBe('#1042');
  });

  it('frais offerts à 0 ; ligne avec variante et quantité', () => {
    expect(texteFrais(0, fr)).toBe('Offerte');
    expect(texteFrais(3_000, fr)).toBe(montant(3_000));
    expect(texteLigne(ligne('Robe wax', 'M', 2))).toBe('Robe wax · M × 2');
    expect(texteLigne(ligne('Sac', 'taille_unique'))).toBe('Sac × 1');
  });

  it('résumé de liste : le premier article, et combien d’autres', () => {
    expect(resume(commande([ligne('Robe')]))).toBe('Robe');
    expect(resume(commande([ligne('Robe'), ligne('Sac'), ligne('Foulard')]))).toBe('Robe +2');
  });

  it('tous les statuts ont un libellé, dans les deux langues', () => {
    for (const langue of ['fr', 'mg'] as const) {
      for (const s of order.ORDER_STATUSES) {
        expect(LIBELLES_COMMANDE[langue].statuts[s].length).toBeGreaterThan(0);
      }
    }
  });

  it('jamais « gardé par JP » ni « directement la boutique » à l’écran (R-E1, DP-07)', () => {
    const tout = JSON.stringify(LIBELLES_COMMANDE).toLowerCase();
    expect(tout).not.toMatch(/gard[ée] par jp|directement/);
  });
});

describe('ClientCommande', () => {
  it('POST /commandes avec la clé ; GET d’une commande et de la liste', async () => {
    const c = commande([ligne('Robe')]);
    const appels: { url: string; init: RequestInit }[] = [];
    const client = new ClientCommande({
      base: 'https://api.test',
      token: () => 'jeton',
      fetch: async (url, init) => {
        appels.push({ url: String(url), init: init ?? {} });
        const corps =
          String(url).endsWith('/commandes') && init?.method === 'GET' ? { items: [c] } : c;
        return new Response(JSON.stringify(corps), { status: 200 });
      },
    });
    const saisie = { shopId: c.shop.id, addressId: c.addressId! };
    expect(await client.creer(saisie, 'cle-1')).toEqual(c);
    expect(await client.lire(c.id)).toEqual(c);
    expect((await client.lister()).items).toEqual([c]);
    const entetes = appels[0]!.init.headers as Record<string, string>;
    expect(appels[0]).toMatchObject({
      url: 'https://api.test/commandes',
      init: { method: 'POST' },
    });
    expect(entetes['Idempotency-Key'] ?? entetes['idempotency-key']).toBe('cle-1');
    expect(JSON.parse(String(appels[0]!.init.body))).toEqual(saisie);
    expect(appels[1]!.url).toBe(`https://api.test/commandes/${c.id}`);
  });

  it('un refus garde son code (NE_LIVRE_PAS_ICI)', async () => {
    const client = new ClientCommande({
      base: 'https://api.test',
      token: () => 'jeton',
      fetch: async () =>
        new Response(JSON.stringify({ code: 'NE_LIVRE_PAS_ICI', message: 'Pas ici.' }), {
          status: 409,
        }),
    });
    await expect(client.creer({ shopId: id(), addressId: id() }, 'k')).rejects.toMatchObject({
      status: 409,
      body: { code: 'NE_LIVRE_PAS_ICI' },
    });
  });
});

describe('F5.9 — la livraison annoncée, figée à l’achat (RD-4)', () => {
  it('rappelée tant que le colis n’est pas arrivé', () => {
    expect(texteAnnonce({ announcedDeliveryBy: '2026-08-16', status: 'shipped' }, fr)).toBe(
      'Livraison annoncée vers le 16 août',
    );
    expect(texteAnnonce({ announcedDeliveryBy: '2026-08-16', status: 'confirmed' }, fr)).toBeNull();
    expect(texteAnnonce({ announcedDeliveryBy: null, status: 'paid' }, fr)).toBeNull();
  });
});
