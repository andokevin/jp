/** S9.2, F1.19 (RC-5) — le partage : liens et aperçu de lien */
import { describe, expect, it } from 'vitest';

import {
  balisesApercu,
  echapper,
  imageSure,
  lienVitrine,
  pageApercu,
  PAGES_PARTAGEABLES,
  resume,
} from './share.js';

const A = {
  titre: 'Miora Boutique',
  description: 'Robes de Tana',
  url: 'https://jp.mg/b/miora',
  image: 'https://m.jp.mg/logo.webp',
  type: 'website',
  langue: 'fr',
  lienApplication: 'jp://b/miora',
  libelleOuvrir: 'Ouvrir dans JP',
} as const;

describe('partage — liens', () => {
  it('une seule adresse de vitrine : /b/<slug>, déclarée et partagée', () => {
    expect(lienVitrine('miora boutique')).toBe('https://jp.mg/b/miora%20boutique');
    expect(PAGES_PARTAGEABLES.map((p) => p.chemin)).toContain('/b/:slug');
    expect(PAGES_PARTAGEABLES).toHaveLength(5);
  });
});

describe('partage — aperçu', () => {
  it('balises Open Graph et locale selon la langue', () => {
    const h = pageApercu(A);
    expect(h).toContain('<meta property="og:title" content="Miora Boutique">');
    expect(h).toContain('<meta property="og:image" content="https://m.jp.mg/logo.webp">');
    expect(h).toContain('fr_MG');
    expect(balisesApercu({ ...A, langue: 'mg' })).toContain('mg_MG');
    expect(h).toContain('href="jp://b/miora"');
  });

  it('un nom piégé est échappé partout', () => {
    const h = pageApercu({ ...A, titre: '<script>alert(1)</script>"x' });
    expect(h).not.toContain('<script>');
    expect(h).toContain('&lt;script&gt;alert(1)&lt;/script&gt;&quot;x');
    expect(echapper(`a&b'"`)).toBe('a&amp;b&#39;&quot;');
  });

  it('image : https bien formée seulement ; description résumée', () => {
    expect(imageSure('javascript:alert(1)')).toBeNull();
    expect(imageSure('http://m.jp.mg/x.jpg')).toBeNull();
    expect(imageSure('pas une url')).toBeNull();
    expect(pageApercu({ ...A, image: 'javascript:x' })).not.toContain('og:image');
    expect(resume('  ', 'repli')).toBe('repli');
    expect(resume('a  b\n c', 'x')).toBe('a b c');
    expect(resume('x'.repeat(300), '')).toHaveLength(200);
  });
});
