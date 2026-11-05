/** V2-4a — le direct côté écran, sans React Native. */
import { describe, expect, it } from 'vitest';
import type { live } from '@jp/contracts';

import { LIBELLES_DIRECT } from './libelles.js';
import {
  auteur,
  basculerArticle,
  chrono,
  debutDe,
  dernierId,
  fusionnerMessages,
  MESSAGES_GARDES,
  resumeBilan,
} from './vue.js';

const fr = LIBELLES_DIRECT.fr;
const msg = (n: number, extra: Partial<live.LiveMessage> = {}): live.LiveMessage => ({
  id: `0192${String(n).padStart(4, '0')}-0000-7000-8000-000000000000`,
  author: 'Hanta',
  fromShop: false,
  text: `m${n}`,
  at: '2026-11-07T18:00:00Z',
  hidden: false,
  ...extra,
});

describe('fusionnerMessages (F2.10 — une coupure ne fait rien perdre)', () => {
  it('ajoute dans l’ordre, sans doublon ; la version relue remplace l’ancienne', () => {
    const a = fusionnerMessages([], [msg(1), msg(2)]);
    const b = fusionnerMessages(a, [msg(2, { hidden: true }), msg(3)]);
    expect(b.map((m) => m.text)).toEqual(['m1', 'm2', 'm3']);
    expect(b[1]?.hidden).toBe(true);
    expect(dernierId(b)).toBe(msg(3).id);
    expect(fusionnerMessages(b, [])).toBe(b);
  });

  it('garde les derniers seulement', () => {
    const beaucoup = Array.from({ length: MESSAGES_GARDES + 5 }, (_, i) => msg(i + 1));
    const r = fusionnerMessages([], beaucoup);
    expect(r).toHaveLength(MESSAGES_GARDES);
    expect(r[0]?.text).toBe('m6');
  });
});

describe('le reste', () => {
  it('chrono : minutes, puis heures', () => {
    const debut = '2026-11-07T18:00:00Z';
    expect(chrono(null, new Date())).toBe('0:00');
    expect(chrono(debut, new Date('2026-11-07T18:12:04Z'))).toBe('12:04');
    expect(chrono(debut, new Date('2026-11-07T19:02:03Z'))).toBe('1:02:03');
  });

  it('debutDe : maintenant, dans 1 h, ce soir 19 h (demain passé 18 h), demain', () => {
    const midi = new Date(2026, 10, 7, 12, 0, 0);
    expect(debutDe('maintenant', midi)).toBeUndefined();
    expect(new Date(debutDe('dans1h', midi)!).getHours()).toBe(13);
    const soir = new Date(debutDe('ce_soir', midi)!);
    expect([soir.getDate(), soir.getHours()]).toEqual([7, 19]);
    const tard = new Date(debutDe('ce_soir', new Date(2026, 10, 7, 20, 0, 0))!);
    expect([tard.getDate(), tard.getHours()]).toEqual([8, 19]);
    expect(new Date(debutDe('demain', midi)!).getDate()).toBe(8);
  });

  it('basculerArticle garde l’ordre de choix', () => {
    expect(basculerArticle(['a', 'b'], 'c')).toEqual(['a', 'b', 'c']);
    expect(basculerArticle(['a', 'b', 'c'], 'b')).toEqual(['a', 'c']);
  });

  it('auteur : la boutique, un prénom, ou « Une cliente »', () => {
    expect(auteur(fr, msg(1, { fromShop: true }), 'Chez Tiana')).toBe('Chez Tiana');
    expect(auteur(fr, msg(1), 'Chez Tiana')).toBe('Hanta');
    expect(auteur(fr, msg(1, { author: null }), 'Chez Tiana')).toBe('Une cliente');
  });

  it('le bilan en une ligne', () => {
    const b = { durationS: 3600, soldCount: 4, revenue: 210_000, expiredCount: 1, unsold: [] };
    expect(resumeBilan(fr, b, (n) => String(n))).toBe('4 vendus · 210000 Ar');
  });
});
