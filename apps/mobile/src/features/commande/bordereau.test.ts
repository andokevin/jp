/** F5.1 — le bordereau côté écran : des lignes à recopier sans ambiguïté. */
import { describe, expect, it } from 'vitest';
import type { order } from '@jp/contracts';

import { ClientCommande } from './api.js';
import { adresseBordereau, ligneBordereau, telephoneBordereau } from './bordereau-vue.js';
import { LIBELLES_COMMANDE } from './libelles.js';

const l = LIBELLES_COMMANDE.fr;
const B = (o: Partial<order.PackingSlip> = {}): order.PackingSlip => ({
  orderId: '01920000-0000-7000-8000-000000000042',
  number: '1042',
  status: 'preparing',
  recipient: { firstName: 'Hanta', phone: '0341234567', phoneVerified: true },
  address: { label: 'Maison', neighborhood: 'Isoraka', landmarks: 'Portail bleu' },
  lines: [{ name: 'Robe wax', size: 'M', color: 'Bleu', quantity: 2 }],
  pieces: 2,
  buyerNote: null,
  shippingMethod: null,
  handover: null,
  ...o,
});

describe('F5.1 — le bordereau (écran)', () => {
  it('une ligne par article : nom, taille, couleur, quantité', () => {
    expect(ligneBordereau(B().lines[0]!)).toMatch(/^Robe wax · M.*Bleu × 2$/);
  });

  it('le téléphone : vérifié ou non, ou « Pas de numéro »', () => {
    expect(telephoneBordereau(B(), l)).toBe('0341234567 · vérifié par SMS');
    expect(
      telephoneBordereau(
        B({ recipient: { firstName: null, phone: '032', phoneVerified: false } }),
        l,
      ),
    ).toBe('032 · non vérifié');
    expect(
      telephoneBordereau(
        B({ recipient: { firstName: null, phone: null, phoneVerified: false } }),
        l,
      ),
    ).toBe(l.sansTelephone);
  });

  it('l’adresse dans l’ordre où on la cherche : quartier, repères, nom', () => {
    expect(adresseBordereau(B())).toEqual(['Isoraka', 'Portail bleu', 'Maison']);
    expect(
      adresseBordereau(
        B({ address: { label: 'Maison', neighborhood: 'Isoraka', landmarks: null } }),
      ),
    ).toEqual(['Isoraka', 'Maison']);
    expect(adresseBordereau(B({ address: null }))).toEqual([]);
  });

  it('GET /boutique/commandes/:id/bordereau', async () => {
    const appels: string[] = [];
    const c = new ClientCommande({
      base: 'https://api.test',
      token: () => 'jeton',
      fetch: (async (url: string) => {
        appels.push(url);
        return new Response(JSON.stringify(B()), { status: 200 });
      }) as unknown as typeof fetch,
    });
    expect((await c.bordereau(B().orderId)).number).toBe('1042');
    expect(appels).toEqual([`https://api.test/boutique/commandes/${B().orderId}/bordereau`]);
  });
});
