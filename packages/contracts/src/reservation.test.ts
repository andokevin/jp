/** F1.10 — le contrat de la réservation (RR-10, RR-11) */
import { describe, expect, it } from 'vitest';

import { etatMinuteur, ReservationCreateSchema } from './reservation.js';

const V = '0192f0a0-0000-7000-8000-000000000001';

describe('F1.10 — etatMinuteur (RR-10)', () => {
  it('décompte depuis le reste du serveur, jamais négatif', () => {
    expect(etatMinuteur(272, 0, false)).toMatchObject({ texte: '4:32', urgent: false });
    expect(etatMinuteur(272, 224.5, false)).toMatchObject({ texte: '0:48', urgent: true });
    expect(etatMinuteur(10, 30, false)).toMatchObject({ texte: '0:00', fini: true });
  });

  it('suspendu : figé, aucun chiffre', () => {
    expect(etatMinuteur(100, 50, true)).toEqual({
      texte: '',
      resteS: 0,
      urgent: false,
      fini: false,
      suspendu: true,
    });
  });
});

describe('F1.10 — ReservationCreateSchema (RR-11)', () => {
  it('quantité 1 par défaut, de 1 à 10 ; un direct seulement en direct', () => {
    expect(ReservationCreateSchema.parse({ variantId: V, origin: 'catalogue' }).quantity).toBe(1);
    expect(
      ReservationCreateSchema.safeParse({ variantId: V, origin: 'catalogue', quantity: 11 })
        .success,
    ).toBe(false);
    expect(
      ReservationCreateSchema.safeParse({ variantId: V, origin: 'catalogue', liveStreamId: V })
        .success,
    ).toBe(false);
    expect(
      ReservationCreateSchema.safeParse({ variantId: V, origin: 'direct', liveStreamId: V })
        .success,
    ).toBe(true);
  });
});
