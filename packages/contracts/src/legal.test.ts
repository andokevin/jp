/** F13.7 — les textes, la version et les durées : une seule source cohérente. */
import { describe, expect, it } from 'vitest';
import {
  CGU,
  CONFIDENTIALITE,
  DOCUMENTS,
  LEGAL_DOCUMENTS,
  LEGAL_VERSION,
  RETENTION,
} from './legal.js';

const texte = (d: typeof CGU) => d.sections.flatMap((s) => [s.titre, ...s.paragraphes]).join('\n');

describe('F13.7 — legal', () => {
  it('la version est une date AAAA-MM-JJ, citée dans les deux textes', () => {
    expect(LEGAL_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(texte(CGU)).toContain(LEGAL_VERSION);
    expect(texte(CONFIDENTIALITE)).toContain(LEGAL_VERSION);
  });

  it('RC-4 — chaque durée de conservation est annoncée dans la politique de confidentialité', () => {
    const t = texte(CONFIDENTIALITE);
    for (const r of RETENTION) {
      expect(t).toContain(`${r.categorie} — pour ${r.finalite} — ${r.duree}.`);
    }
  });

  it('une durée en jours est dite en jours (ou en un jour) dans le texte', () => {
    for (const r of RETENTION.filter((x) => x.jours !== null)) {
      expect(r.duree).toBe(r.jours === 1 ? '1 jour' : `${r.jours} jours`);
    }
  });

  it('chaque document est complet : des sections, aucune vide', () => {
    for (const cle of LEGAL_DOCUMENTS) {
      const d = DOCUMENTS[cle];
      expect(d.sections.length).toBeGreaterThan(0);
      for (const s of d.sections) expect(s.paragraphes.length).toBeGreaterThan(0);
    }
  });

  it('DP-04, RS-7 — ce que les textes promettent est ce que fait le produit', () => {
    const cgu = texte(CGU);
    expect(cgu).toMatch(/JP ne transporte pas les colis/);
    expect(cgu).toMatch(/c’est elle qui rembourse/);
  });
});
