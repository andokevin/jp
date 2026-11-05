/** V2-3 — le contrat des abonnements : R-Q3 tenu par le schéma lui-même. */
import { describe, expect, it } from 'vitest';
import { FollowersSchema, FollowPrefsSchema, FollowerSchema, PATHS } from './follow.js';

describe('R-Q3 — une abonnée : un prénom et une date, rien d’autre', () => {
  it('une clé de plus (courriel, numéro) casse la lecture', () => {
    const base = { firstName: 'Hanta', since: '2026-06-12T09:00:00Z' };
    expect(FollowerSchema.safeParse(base).success).toBe(true);
    expect(FollowerSchema.safeParse({ ...base, email: 'h@jp.mg' }).success).toBe(false);
    expect(FollowerSchema.safeParse({ ...base, phone: '+261340000000' }).success).toBe(false);
    expect(
      FollowersSchema.safeParse({
        count: 1,
        new30d: 1,
        elements: [{ ...base, email: 'h@jp.mg' }],
        curseurSuivant: null,
      }).success,
    ).toBe(false);
  });
});

describe('réglages et chemins', () => {
  it('un seul réglage, booléen', () => {
    expect(FollowPrefsSchema.safeParse({ promoNotifications: false }).success).toBe(true);
    expect(FollowPrefsSchema.safeParse({ promoNotifications: 'non' }).success).toBe(false);
    expect(FollowPrefsSchema.safeParse({}).success).toBe(false);
  });

  it('le motif et l’adresse d’une boutique', () => {
    expect(PATHS.abonnement()).toBe('/moi/abonnements/:ref');
    expect(PATHS.abonnement('chez hanta')).toBe('/moi/abonnements/chez%20hanta');
  });
});
