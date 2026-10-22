/** F5.2 — la frise, la même des deux côtés ; les gestes ; le client. */
import { describe, expect, it } from 'vitest';
import type { order } from '@jp/contracts';

import { ClientCommande } from './api.js';
import { actionBoutique, dateHeure, etapesFrise, receptionProposee } from './frise-vue.js';
import { LIBELLES_COMMANDE } from './libelles.js';

const l = LIBELLES_COMMANDE.fr;
const shop = {
  id: '01920000-0000-7000-8000-000000000001',
  nom: 'Miora',
  slug: 'miora',
  logoUrl: null,
  verifiee: true,
};
const T = (status: order.TimelineStepStatus, at: string, by: 'buyer' | 'shop' | null) => ({
  status,
  at,
  by,
});

describe('F5.2 — la frise', () => {
  const c = {
    status: 'shipped' as const,
    shop,
    timeline: [
      T('paid', '2026-08-12T16:42:00.000Z', null),
      T('preparing', '2026-08-13T05:10:00.000Z', 'shop'),
      T('shipped', '2026-08-13T11:30:00.000Z', 'shop'),
    ],
  };

  it('cinq étapes : faites, la courante, à venir ; dates à l’heure de Madagascar', () => {
    const f = etapesFrise(c, l, 'acheteuse');
    expect(f.map((e) => [e.libelle, e.etat])).toEqual([
      ['Payée', 'fait'],
      ['En préparation', 'fait'],
      ['Expédiée', 'courant'],
      ['Livrée', 'avenir'],
      ['Reçue', 'avenir'],
    ]);
    expect(f[0]?.date).toBe('12 août · 19 h 42');
    expect(f[2]?.date).toBe('13 août · 14 h 30');
  });

  it('R-L3 — la même frise ; seul le « par … » suit qui lit', () => {
    const acheteuse = etapesFrise(c, l, 'acheteuse');
    const boutique = etapesFrise(c, l, 'boutique');
    expect(acheteuse.map((e) => [e.statut, e.date, e.etat])).toEqual(
      boutique.map((e) => [e.statut, e.date, e.etat]),
    );
    expect(acheteuse[1]?.auteur).toBe('par Miora');
    expect(boutique[1]?.auteur).toBe('par vous');
    expect(acheteuse[0]?.auteur).toBeNull();
  });

  it('avant le paiement : pas de frise', () => {
    expect(etapesFrise({ ...c, timeline: [] }, l, 'acheteuse')).toEqual([]);
  });

  it('le geste de la boutique, puis « J’ai reçu » pour l’acheteuse', () => {
    expect(actionBoutique({ status: 'paid' }, l)?.libelle).toBe('Commencer la préparation');
    expect(actionBoutique({ status: 'preparing' }, l)?.statut).toBe('shipped');
    expect(actionBoutique({ status: 'shipped' }, l)?.statut).toBe('delivered');
    expect(actionBoutique({ status: 'delivered' }, l)).toBeNull();
    expect(actionBoutique({ status: 'awaiting_payment' }, l)).toBeNull();
    expect(receptionProposee({ status: 'shipped' })).toBe(true);
    expect(receptionProposee({ status: 'delivered' })).toBe(true);
    expect(receptionProposee({ status: 'preparing' })).toBe(false);
  });

  it('minuit passe à l’heure de Madagascar', () => {
    expect(dateHeure('2026-08-12T21:05:00.000Z', l)).toBe('13 août · 0 h 05');
  });

  it('POST …/statut avec le moyen ; POST …/recue', async () => {
    const appels: { url: string; init: RequestInit }[] = [];
    const client = new ClientCommande({
      base: 'https://api.test',
      token: () => 'jeton',
      fetch: (async (url: string, init: RequestInit) => {
        appels.push({ url, init });
        return new Response(JSON.stringify({ code: 'TRANSITION_INTERDITE', message: 'x' }), {
          status: 409,
        });
      }) as unknown as typeof fetch,
    });
    const id = '01920000-0000-7000-8000-000000000042';
    await expect(
      client.avancer(id, { status: 'shipped', method: 'coursier' }, 'cle-livraison-001'),
    ).rejects.toThrow();
    await expect(client.recue(id, 'cle-livraison-002')).rejects.toThrow();
    expect(appels.map((a) => a.url)).toEqual([
      `https://api.test/boutique/commandes/${id}/statut`,
      `https://api.test/commandes/${id}/recue`,
    ]);
    expect(JSON.parse(String(appels[0]?.init.body))).toEqual({
      status: 'shipped',
      method: 'coursier',
    });
  });
});
