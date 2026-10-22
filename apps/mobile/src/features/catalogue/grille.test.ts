/** F1.2 — la grille de variantes à l'écran, sans téléphone (design §2) */
import { describe, expect, it } from 'vitest';
import { article } from '@jp/contracts';

import {
  ajouterCouleur,
  ajouterTaille,
  basculerCouleur,
  basculerTaille,
  blocagesDe,
  casesDe,
  depuisVariantes,
  estSimple,
  grillePrete,
  grilleSimple,
  phraseGrille,
  saisirQuantite,
  totaux,
  toutA,
  type EtatGrille,
} from './grille.js';
import { LIBELLES_ARTICLE } from './libelles.js';

const fr = LIBELLES_ARTICLE.fr;

const variante = (
  size: string,
  color: string,
  stock: number,
  reserved = 0,
): article.VariantOwn => ({
  id: crypto.randomUUID(),
  size,
  color,
  stock,
  reserved,
  soldOut: stock - reserved <= 0,
});

/** S, M × Bleu, Noir, toutes à 1. */
const deuxSurDeux = (): EtatGrille =>
  toutA(
    basculerCouleur(
      basculerCouleur(basculerTaille(basculerTaille(grilleSimple(0), 'm'), 's'), 'bleu'),
      'Noir',
    ),
    1,
  );

describe('F1.2 — la grille simple de F1.1', () => {
  it('une case taille_unique, la quantité de la fiche', () => {
    const g = grilleSimple(3);
    expect(estSimple(g)).toBe(true);
    expect(casesDe(g)).toEqual([{ size: article.SIZE_ONE, color: '', quantity: 3 }]);
    expect(phraseGrille(fr, g)).toBe('Taille unique · 3 pièces');
  });
});

describe('F1.2 — tailles et couleurs (RV-1, RV-8)', () => {
  it('le produit complet, normalisé, dans l’ordre du vêtement', () => {
    const g = deuxSurDeux();
    expect(g.tailles).toEqual(['S', 'M']);
    expect(g.couleurs).toEqual(['Bleu', 'Noir']);
    expect(casesDe(g)?.map((c) => `${c.size}/${c.color}=${c.quantity}`)).toEqual([
      'S/Bleu=1',
      'S/Noir=1',
      'M/Bleu=1',
      'M/Noir=1',
    ]);
    expect(totaux(g)).toEqual({ variantes: 4, pieces: 4 });
    expect(phraseGrille(fr, g)).toBe('S, M × Bleu, Noir · 4 pièces');
  });

  it('décocher puis recocher une taille rend ce qu’on avait tapé', () => {
    let g = saisirQuantite(deuxSurDeux(), 'M', 'Bleu', '7');
    g = basculerTaille(basculerTaille(g, 'M'), 'M');
    expect(casesDe(g)?.find((c) => c.size === 'M' && c.color === 'Bleu')?.quantity).toBe(7);
  });

  it('ajouter une valeur déjà là ne la retire pas (le champ libre valide deux fois)', () => {
    const g = deuxSurDeux();
    expect(ajouterTaille(ajouterTaille(g, 'xl'), 'XL').tailles).toEqual(['S', 'M', 'XL']);
    expect(ajouterCouleur(g, ' noir ').couleurs).toEqual(['Bleu', 'Noir']);
  });

  it('une case vide ou illisible éteint l’envoi', () => {
    const g = saisirQuantite(deuxSurDeux(), 'S', 'Noir', '');
    expect(casesDe(g)).toBeNull();
    expect(grillePrete(g, [])).toBe(false);
    expect(saisirQuantite(g, 'S', 'Noir', '12a345').quantites).toMatchObject({
      [article.cleVariante('S', 'Noir')]: '1234',
    });
  });

  it('au-delà de 60 cases, la grille est refusée avant l’envoi', () => {
    let g = grilleSimple(0);
    for (let i = 30; i < 41; i += 1) g = basculerTaille(g, String(i));
    for (const c of ['A', 'B', 'C', 'D', 'E', 'F']) g = basculerCouleur(g, c);
    expect(totaux(g).variantes).toBe(66);
    expect(grillePrete(g, [])).toBe(false);
  });
});

describe('F1.2 — la grille d’un article existant', () => {
  it('se relit depuis ses variantes', () => {
    const g = depuisVariantes([variante('L', 'Noir', 2), variante('S', 'Noir', 1)]);
    expect(g.tailles).toEqual(['S', 'L']);
    expect(casesDe(g)).toEqual([
      { size: 'S', color: 'Noir', quantity: 1 },
      { size: 'L', color: 'Noir', quantity: 2 },
    ]);
  });

  it('RV-4 — une case sous le réservé, ou une variante réservée retirée, bloque', () => {
    const vs = [variante('M', 'Bleu', 3, 2), variante('L', 'Bleu', 1)];
    const g = depuisVariantes(vs);
    expect(blocagesDe(g, vs)).toEqual([]);
    expect(blocagesDe(saisirQuantite(g, 'M', 'Bleu', '1'), vs)).toEqual([
      { libelle: 'M · Bleu', reserved: 2 },
    ]);
    expect(blocagesDe(basculerTaille(g, 'M'), vs)).toEqual([{ libelle: 'M · Bleu', reserved: 2 }]);
    expect(grillePrete(saisirQuantite(g, 'M', 'Bleu', '2'), vs)).toBe(true);
  });
});

describe('F1.2 — la microcopie (design §5)', () => {
  it('le résumé s’accorde au singulier', () => {
    expect(fr.resumeGrille(1, 1)).toBe('1 variante · 1 pièce au total');
    expect(fr.resumeGrille(6, 9)).toBe('6 variantes · 9 pièces au total');
    expect(fr.reserveesMin('M · Bleu', 2)).toBe('M · Bleu : 2 pièces réservées, pas moins.');
  });
});
