/** F5.11 — le fil de remise côté écran. Spec : docs/specs/F5.11-fil-remise.md §6 */
import { describe, expect, it } from 'vitest';
import type { order } from '@jp/contracts';
import { ApiRequestFailed, Offline } from '@jp/identite';

import { ClientCommande } from './api.js';
import { LIBELLES_COMMANDE } from './libelles.js';
import {
  erreurRemise,
  etatPoint,
  heuresDisponibles,
  joursProposes,
  moment,
  phrasePoint,
  remiseOuverte,
  saisiePoint,
} from './remise-vue.js';

const l = LIBELLES_COMMANDE.fr;
const ID = '01920000-0000-7000-8000-000000000042';
const F = (o: Partial<order.HandoverThread> = {}): order.HandoverThread => ({
  orderId: ID,
  number: '1042',
  open: true,
  counterpart: { name: 'Miora' },
  point: null,
  messages: [],
  ...o,
});
const POINT = {
  location: 'Isoraka, pharmacie',
  time: '2026-10-23T13:00:00.000Z',
  proposedByMe: false,
  proposedAt: '2026-10-21T17:00:00.000Z',
  agreedAt: null,
};
/** Mercredi 21 octobre 2026, 9 h 30 à Madagascar (6 h 30 UTC). */
const MATIN = new Date('2026-10-21T06:30:00.000Z');
/** Le même jour, 23 h à Madagascar. */
const SOIR = new Date('2026-10-21T20:00:00.000Z');
const date = (iso: string) => iso.slice(0, 10);

describe('F5.11 — le point de remise (écran)', () => {
  it('quatre états : aucun, attend l’autre, à accepter, convenu', () => {
    expect(etatPoint(F())).toBe('aucun');
    expect(etatPoint(F({ point: { ...POINT, proposedByMe: true } }))).toBe('attendAutre');
    expect(etatPoint(F({ point: POINT }))).toBe('aAccepter');
    expect(etatPoint(F({ point: { ...POINT, agreedAt: '2026-10-21T18:00:00.000Z' } }))).toBe(
      'convenu',
    );
  });

  it('la phrase nomme l’autre partie, ou « la boutique » / « l’acheteuse » sans nom', () => {
    expect(phrasePoint(F({ point: POINT }), l, false, date)).toBe('Proposé par Miora.');
    expect(
      phrasePoint(
        F({ counterpart: { name: null }, point: { ...POINT, proposedByMe: true } }),
        l,
        true,
        date,
      ),
    ).toBe('Vous l’avez proposé : l’acheteuse doit accepter.');
    expect(
      phrasePoint(F({ point: { ...POINT, agreedAt: '2026-10-21T18:00:00.000Z' } }), l, false, date),
    ).toBe('Convenu le 2026-10-21.');
  });

  it('les jours à l’heure de Madagascar : « Aujourd’hui », « Demain », puis « ven. 23 »', () => {
    const jours = joursProposes(SOIR, l);
    expect(jours).toHaveLength(7);
    expect(jours.slice(0, 3).map((j) => j.libelle)).toEqual(['Aujourd’hui', 'Demain', 'ven. 23']);
  });

  it('les heures déjà passées tombent ; 16 h à Madagascar, c’est 13 h UTC', () => {
    expect(heuresDisponibles(MATIN, 0)).toEqual([10, 12, 14, 16, 18]);
    expect(heuresDisponibles(SOIR, 0)).toEqual([]);
    expect(heuresDisponibles(SOIR, 1)).toEqual([8, 10, 12, 14, 16, 18]);
    expect(moment(SOIR, 1, 16)).toBe('2026-10-22T13:00:00.000Z');
  });

  it('la proposition : lieu de 2 caractères au moins, jour et heure à venir', () => {
    expect(saisiePoint('  Isoraka  ', 1, 16, SOIR)).toEqual({
      location: 'Isoraka',
      time: '2026-10-22T13:00:00.000Z',
    });
    expect(saisiePoint('I', 1, 16, SOIR)).toBeNull();
    expect(saisiePoint('Isoraka', null, 16, SOIR)).toBeNull();
    expect(saisiePoint('Isoraka', 0, 8, MATIN)).toBeNull();
  });

  it('les erreurs : codes du fil traduits, hors ligne, sinon générique', () => {
    expect(
      erreurRemise(new ApiRequestFailed(409, { code: 'PROPOSITION_CHANGEE', message: 'x' }), l),
    ).toBe(l.remiseErreurs.PROPOSITION_CHANGEE);
    expect(erreurRemise(new Offline('x'), l)).toBe(l.horsLigne);
    expect(erreurRemise(new ApiRequestFailed(500, null), l)).toBe(l.erreur);
  });

  it('le lien « Point de remise » : dès que la frise commence (payée)', () => {
    expect(remiseOuverte({ timeline: [] })).toBe(false);
    expect(
      remiseOuverte({ timeline: [{ status: 'paid', at: '2026-10-21T06:30:00.000Z', by: null }] }),
    ).toBe(true);
  });

  it('le client : GET, POST messages, PUT point, POST accord — avec la clé', async () => {
    const appels: [string, string, string | null][] = [];
    const c = new ClientCommande({
      base: 'https://api.test',
      token: () => 'jeton',
      fetch: (async (url: string, init: RequestInit) => {
        const h = init.headers as Record<string, string>;
        appels.push([init.method ?? 'GET', url, h['Idempotency-Key'] ?? null]);
        return new Response(JSON.stringify(F()), { status: 200 });
      }) as unknown as typeof fetch,
    });
    await c.remise(ID);
    await c.ecrireRemise(ID, { text: 'Bonjour' }, 'k1');
    await c.proposerRemise(ID, { location: 'Isoraka', time: POINT.time }, 'k2');
    await c.accepterRemise(ID, { proposedAt: POINT.proposedAt }, 'k3');
    const base = `https://api.test/commandes/${ID}/remise`;
    expect(appels).toEqual([
      ['GET', base, null],
      ['POST', `${base}/messages`, 'k1'],
      ['PUT', `${base}/point`, 'k2'],
      ['POST', `${base}/accord`, 'k3'],
    ]);
  });
});
