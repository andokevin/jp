/** F1.7 — la machine d'états d'un article (RE-1, RE-2, D1, D5) */
import { describe, expect, it } from 'vitest';

import { ArticleStatusChangeSchema, PATHS, peutPasser } from './article.js';

describe('F1.7 — RE-2, les transitions', () => {
  it('brouillon → en ligne ; en ligne → masqué ou brouillon ; masqué → en ligne ou brouillon', () => {
    expect(peutPasser('draft', 'online')).toBe(true);
    expect(peutPasser('online', 'hidden')).toBe(true);
    expect(peutPasser('online', 'draft')).toBe(true);
    expect(peutPasser('hidden', 'online')).toBe(true);
    expect(peutPasser('hidden', 'draft')).toBe(true);
  });

  it('on ne masque pas un brouillon ; rester dans son état est permis', () => {
    expect(peutPasser('draft', 'hidden')).toBe(false);
    expect(peutPasser('draft', 'draft')).toBe(true);
    expect(peutPasser('sold_out', 'online')).toBe(false);
  });
});

describe('F1.7 — RE-1, « épuisé » ne se demande pas', () => {
  it('le schéma refuse sold_out', () => {
    expect(ArticleStatusChangeSchema.safeParse({ status: 'sold_out' }).success).toBe(false);
    expect(ArticleStatusChangeSchema.safeParse({ status: 'hidden' }).success).toBe(true);
  });
});

describe('F1.7 — D5, l’adresse', () => {
  it('le motif pour le serveur, l’adresse encodée pour un client', () => {
    expect(PATHS.statut()).toBe('/boutique/articles/:id/statut');
    expect(PATHS.statut('a b')).toBe('/boutique/articles/a%20b/statut');
  });
});
