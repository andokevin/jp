/** F13.7 — les écrans juridiques : la route validée, les libellés dans les deux langues. */
import { describe, expect, it } from 'vitest';

import { LIBELLES_JURIDIQUE } from './libelles.js';
import { documentDe } from './juridique-vue.js';

describe('F13.7 — juridique', () => {
  it('documentDe : les deux documents connus, rien d’autre', () => {
    expect(documentDe('cgu')).toBe('cgu');
    expect(documentDe(['confidentialite'])).toBe('confidentialite');
    expect(documentDe('autre')).toBeNull();
    expect(documentDe(undefined)).toBeNull();
  });

  it('la mention forme une phrase complète dans chaque langue', () => {
    for (const l of Object.values(LIBELLES_JURIDIQUE)) {
      const phrase = `${l.mentionAvant}${l.mentionCgu}${l.mentionEt}${l.mentionConfidentialite}${l.mentionApres}`;
      expect(phrase).toMatch(/\.$/);
      expect(phrase).not.toMatch(/ {2}/);
    }
  });

  it('en malgache, l’écran dit que le texte est en français pour l’instant', () => {
    expect(LIBELLES_JURIDIQUE.fr.enFrancais).toBeNull();
    expect(LIBELLES_JURIDIQUE.mg.enFrancais).not.toBeNull();
  });
});
