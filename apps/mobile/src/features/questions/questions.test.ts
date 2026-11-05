/** V2-6 — les questions côté écran, sans React Native. */
import { describe, expect, it } from 'vitest';
import type { question } from '@jp/contracts';

import { LIBELLES_QUESTIONS } from './libelles.js';
import { ajouterPosee, auteurQuestion, dateCourte, refusLocal, visibles } from './vue.js';

const fr = LIBELLES_QUESTIONS.fr;
const q = (n: number, extra: Partial<question.Question> = {}): question.Question => ({
  id: `q${n}`,
  author: 'Hanta',
  text: `Question ${n}`,
  at: '2026-11-12T09:00:00Z',
  reply: null,
  mine: false,
  ...extra,
});

describe('la fiche', () => {
  it('trois visibles repliées, toutes dépliées', () => {
    const liste = [q(1), q(2), q(3), q(4)];
    expect(visibles(liste, false).map((x) => x.id)).toEqual(['q1', 'q2', 'q3']);
    expect(visibles(liste, true)).toHaveLength(4);
  });

  it('le refus local dit quoi faire (numéro, autre messagerie) ; une question ordinaire passe', () => {
    expect(refusLocal(fr, 'mon numéro 034 12 345 67')).toContain('numéros de téléphone');
    expect(refusLocal(fr, 'on parle sur WhatsApp')).toContain('Restez sur JP');
    expect(refusLocal(fr, 'Taille M ?')).toBeNull();
  });

  it('« Vous », un prénom, « Une cliente » ; la date à Madagascar', () => {
    expect(auteurQuestion(fr, q(1, { mine: true }))).toBe('Vous');
    expect(auteurQuestion(fr, q(1))).toBe('Hanta');
    expect(auteurQuestion(fr, q(1, { author: null }))).toBe('Une cliente');
    expect(dateCourte(fr, '2026-11-11T22:00:00Z')).toBe('12 nov.');
  });

  it('la question posée arrive en tête et compte une de plus', () => {
    const page = { count: 1, elements: [q(1)], curseurSuivant: null };
    const apres = ajouterPosee(page, q(2, { mine: true }));
    expect(apres.count).toBe(2);
    expect(apres.elements.map((x) => x.id)).toEqual(['q2', 'q1']);
  });
});
