/** F1.6 — l'écran « Stock » sans téléphone (design §2, §3) */
import { describe, expect, it } from 'vitest';
import type { stock } from '@jp/contracts';

import { LIBELLES_ARTICLE } from './libelles.js';
import {
  correction,
  dateCourte,
  ecartSigne,
  libelleMouvement,
  motifsPermis,
  puceEtat,
  titreLigne,
} from './stock-vue.js';

const fr = LIBELLES_ARTICLE.fr;

const ligne = (extra: Partial<stock.StockRow> = {}): stock.StockRow => ({
  variantId: '01920000-0000-7000-8000-0000000000b1',
  articleId: '01920000-0000-7000-8000-0000000000a1',
  articleName: 'Robe wax',
  photo: null,
  size: 'M',
  color: 'Bleu',
  stock: 5,
  reserved: 2,
  available: 3,
  threshold: 3,
  state: 'low',
  ...extra,
});

const mouvement = (
  type: stock.MovementType,
  delta: number,
  reason: stock.StockReason | null,
): stock.StockMovement => ({
  id: '01920000-0000-7000-8000-0000000000c1',
  type,
  delta,
  reason,
  createdAt: '2026-10-04T22:30:00Z',
});

describe('F1.6 — une ligne', () => {
  it('le titre avec la variante, ou le nom seul', () => {
    expect(titreLigne(ligne())).toBe('Robe wax · M · Bleu');
    expect(titreLigne(ligne({ size: 'taille_unique', color: '' }))).toBe('Robe wax');
  });

  it('la puce : rupture, bas avec le disponible, rien sinon', () => {
    expect(puceEtat(fr, ligne({ state: 'out', available: 0 }))).toEqual({
      texte: 'Rupture',
      ton: 'danger',
    });
    expect(puceEtat(fr, ligne())).toEqual({ texte: 'Bas (3)', ton: 'attention' });
    expect(puceEtat(fr, ligne({ state: 'ok' }))).toBeNull();
  });

  it('le sous-titre montre le réservé seulement s’il y en a', () => {
    expect(fr.enStockReserve(5, 2)).toBe('5 en stock · 2 réservées');
    expect(fr.enStockReserve(5, 0)).toBe('5 en stock');
  });
});

describe('F1.6 — RS-3, RS-4, la correction envoyée', () => {
  it('le compteur porte le disponible ; le serveur reçoit le stock cible et le stock vu', () => {
    expect(correction(ligne(), 6, 'reassort')).toEqual({
      quantity: 8,
      expectedStock: 5,
      reason: 'reassort',
    });
  });

  it('les motifs permis suivent le sens', () => {
    expect(motifsPermis(2)).toEqual(['reassort', 'correction']);
    expect(motifsPermis(-1)).toEqual(['correction', 'perte']);
  });
});

describe('F1.6 — design §3, l’historique', () => {
  it('les libellés des mouvements, l’écart signé', () => {
    expect(libelleMouvement(fr, mouvement('sale', -1, null))).toBe('Vente −1');
    expect(libelleMouvement(fr, mouvement('expiration', 1, null))).toBe('Réservation expirée +1');
    expect(libelleMouvement(fr, mouvement('intake', 5, 'reassort'))).toBe('Réassort +5');
    expect(libelleMouvement(fr, mouvement('adjustment', -2, 'perte'))).toBe('Perte −2');
    expect(libelleMouvement(fr, mouvement('intake', 3, 'creation'))).toBe('Création +3');
    expect(libelleMouvement(fr, mouvement('adjustment', -3, 'grille'))).toBe('Grille −3');
    expect(ecartSigne(0)).toBe('0');
  });

  it('la date à l’heure de Madagascar', () => {
    // 22 h 30 UTC le 4 = 1 h 30 le 5 à Antananarivo.
    expect(dateCourte(fr, '2026-10-04T22:30:00Z')).toBe('5 oct.');
  });
});
