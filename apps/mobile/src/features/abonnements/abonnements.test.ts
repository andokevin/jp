/** V2-3 — les abonnements côté écran, sans React Native. */
import { describe, expect, it } from 'vitest';
import type { follow } from '@jp/contracts';

import { LIBELLES_ABONNEMENTS } from './libelles.js';
import { activite, basculer, depuis, reglerDans, retirerDe } from './vue.js';

const fr = LIBELLES_ABONNEMENTS.fr;

const suivie = (id: string, n = 0, promo = true): follow.FollowedShop => ({
  boutique: { id, nom: `B${id}`, slug: `b${id}`, logoUrl: null, verifiee: true },
  followersCount: 10,
  promoNotifications: promo,
  since: '2026-06-12T09:00:00Z',
  newArticles: n,
});

describe('basculer (R-Q1, optimiste)', () => {
  it('suivre ajoute une abonnée, ne plus suivre en retire une, jamais sous zéro', () => {
    expect(basculer({ following: false, promoNotifications: true, followersCount: 4 })).toEqual({
      following: true,
      promoNotifications: true,
      followersCount: 5,
    });
    expect(basculer({ following: true, promoNotifications: false, followersCount: 0 })).toEqual({
      following: false,
      promoNotifications: false,
      followersCount: 0,
    });
  });
});

describe('les lignes', () => {
  it('l’activité de la semaine, au singulier et au pluriel', () => {
    expect(activite(fr, suivie('1', 0))).toBe('Pas de nouveauté cette semaine');
    expect(activite(fr, suivie('1', 1))).toBe('1 nouveauté cette semaine');
    expect(activite(fr, suivie('1', 3))).toBe('3 nouveautés cette semaine');
  });

  it('« Depuis le 12 juin », à l’heure de Madagascar', () => {
    expect(depuis(fr, '2026-06-12T09:00:00Z')).toBe('Depuis le 12 juin');
    // 22 h UTC le 11 : déjà le 12 à Antananarivo.
    expect(depuis(fr, '2026-06-11T22:00:00Z')).toBe('Depuis le 12 juin');
  });

  it('régler les promotions d’UNE boutique, retirer une boutique', () => {
    const page = [suivie('1'), suivie('2')];
    expect(reglerDans(page, '2', false).map((f) => f.promoNotifications)).toEqual([true, false]);
    expect(retirerDe(page, '1').map((f) => f.boutique.id)).toEqual(['2']);
  });
});
