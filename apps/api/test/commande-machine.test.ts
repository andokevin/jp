/** F3.7 (RC-7) — la machine à états : toute transition non listée est refusée. */
import { describe, expect, it } from 'vitest';
import { order } from '@jp/contracts';
import { exigerTransition, peutPasser, TRANSITIONS } from '../src/modules/commande/machine.js';

const PERMISES = new Set([
  'draft>awaiting_payment',
  'draft>cancelled',
  'awaiting_payment>paid',
  'awaiting_payment>cancelled',
  'paid>preparing',
  'paid>awaiting_threshold',
  'paid>refunded',
  'awaiting_threshold>preparing',
  'awaiting_threshold>refunded',
  'preparing>shipped',
  'preparing>refunded',
  'shipped>delivered',
  'delivered>confirmed',
]);

describe('F3.7 — machine à états', () => {
  it('chaque statut du contrat a une entrée', () => {
    expect(Object.keys(TRANSITIONS).sort()).toEqual([...order.ORDER_STATUSES].sort());
  });

  it('les 100 couples : seuls les 13 listés passent, les autres lèvent TRANSITION_INTERDITE', () => {
    for (const de of order.ORDER_STATUSES) {
      for (const vers of order.ORDER_STATUSES) {
        const attendu = PERMISES.has(`${de}>${vers}`);
        expect(peutPasser(de, vers), `${de} → ${vers}`).toBe(attendu);
        if (attendu) expect(() => exigerTransition(de, vers)).not.toThrow();
        else expect(() => exigerTransition(de, vers)).toThrow(/TRANSITION_INTERDITE/);
      }
    }
  });

  it('les statuts finaux ne mènent nulle part', () => {
    for (const fin of ['confirmed', 'cancelled', 'refunded'] as const) {
      expect(TRANSITIONS[fin]).toEqual([]);
    }
  });
});
