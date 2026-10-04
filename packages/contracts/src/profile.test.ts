/**
 * F0.5 — l'échelle des tailles et le formulaire du profil
 *
 * `sizeBand` est la seule écriture de la correspondance « 38 » ↔ « M » : le
 * fil, le filtre et la feuille « Je prends » la liront tous. Un cas qui casse
 * ici casse partout.
 */
import { describe, expect, it } from 'vitest';
import {
  BuyerProfileResponseSchema,
  BuyerProfileSchema,
  EMPTY_PROFILE,
  pickPreferredSize,
  sizeBand,
  type BuyerProfile,
} from './profile.js';

describe('sizeBand — tout ce qui circule ramené à une bande', () => {
  it.each([
    ['M', 'M'],
    [' m ', 'M'],
    ['38', 'M'],
    ['T38', 'M'],
    ['t 38', 'M'],
    ['EU 38', 'M'],
    ['FR40', 'L'],
    ['Taille 36', 'S'],
    ['32', 'XS'],
    ['34', 'XS'],
    ['44', 'XXL'],
    ['2XL', 'XXL'],
    ['XXXL', '3XL'],
    ['46', '3XL'],
    ['50', '4XL'],
    ['xxxxl', '4XL'],
  ])('« %s » → %s', (saisie, bande) => {
    expect(sizeBand(saisie)).toBe(bande);
  });

  it.each([['37'], ['52'], ['30'], ['XXS'], [''], ['Unique'], ['38/40'], ['M-L']])(
    '« %s » → null : une valeur inconnue n’est jamais devinée',
    (saisie) => {
      expect(sizeBand(saisie)).toBeNull();
    },
  );
});

describe('pickPreferredSize — la présélection du « Je prends » (R-J1)', () => {
  it('rend la taille écrite comme l’article l’écrit', () => {
    expect(pickPreferredSize('M', ['36', '38', '40'])).toBe('38');
    expect(pickPreferredSize('XS', ['T32', 'T34'])).toBe('T32');
    expect(pickPreferredSize('L', ['s', 'm', 'l'])).toBe('l');
  });

  it('rien à présélectionner : bande vide, ou aucune taille dans la bande', () => {
    expect(pickPreferredSize(null, ['38'])).toBeNull();
    expect(pickPreferredSize('XL', ['36', '38'])).toBeNull();
    expect(pickPreferredSize('M', ['Unique'])).toBeNull();
  });
});

describe('BuyerProfileSchema — le formulaire entier', () => {
  const complet: BuyerProfile = {
    tailleHaut: 'M',
    tailleBas: '3XL',
    pointure: 38,
    morphologie: 'round',
    budget: { min: 20_000, max: 50_000 },
    styles: ['wax', 'traditionnel'],
    couleurs: ['rouge', 'noir'],
    mesures: { poitrine: 92, taille: 74, hanches: null },
    categories: ['robe'],
  };

  it('un profil vide est valide, un profil complet aussi', () => {
    expect(BuyerProfileSchema.safeParse(EMPTY_PROFILE).success).toBe(true);
    expect(BuyerProfileSchema.safeParse(complet).success).toBe(true);
  });

  it('refuse la saisie brute : la bande est une liste fermée', () => {
    expect(BuyerProfileSchema.safeParse({ ...complet, tailleHaut: '38' }).success).toBe(false);
  });

  it('budget inversé : refusé, et le chemin désigne le champ', () => {
    const r = BuyerProfileSchema.safeParse({ ...complet, budget: { min: 50_000, max: 20_000 } });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['budget', 'min']);
  });

  it('doublons et dépassements : refusés', () => {
    expect(BuyerProfileSchema.safeParse({ ...complet, styles: ['wax', 'wax'] }).success).toBe(
      false,
    );
    expect(
      BuyerProfileSchema.safeParse({
        ...complet,
        couleurs: ['noir', 'blanc', 'gris', 'beige', 'marron', 'rouge'],
      }).success,
    ).toBe(false);
    expect(
      BuyerProfileSchema.safeParse({ ...complet, mesures: { ...complet.mesures, taille: 39 } })
        .success,
    ).toBe(false);
    expect(BuyerProfileSchema.safeParse({ ...complet, pointure: 38.5 }).success).toBe(false);
  });

  it('PUT remplace : un champ absent est une faute, pas un « inchangé »', () => {
    const { styles: _oublie, ...sansStyles } = complet;
    expect(BuyerProfileSchema.safeParse(sansStyles).success).toBe(false);
  });

  it('strict : une clé inconnue est refusée, à chaque niveau', () => {
    expect(BuyerProfileSchema.safeParse({ ...complet, prenom: 'Rasoa' }).success).toBe(false);
    expect(
      BuyerProfileSchema.safeParse({ ...complet, mesures: { ...complet.mesures, cou: 30 } })
        .success,
    ).toBe(false);
  });

  it('la réponse porte le prénom et la photo à côté du profil', () => {
    expect(
      BuyerProfileResponseSchema.safeParse({ prenom: null, photoUrl: null, profil: complet })
        .success,
    ).toBe(true);
  });
});
