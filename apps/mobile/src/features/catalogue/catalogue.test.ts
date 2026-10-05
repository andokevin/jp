/** F1.1 — la logique des écrans du catalogue, sans téléphone */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { enCours, idsEnvoyes, prochaine, reduirePhotos, type FilePhotos } from './file-photos.js';
import {
  formaterPrix,
  lirePrix,
  lireQuantite,
  peutEnregistrer,
  recadrage,
  saisiePrix,
} from './formulaire.js';
import { LIBELLES_ARTICLE, phrasePourPublier } from './libelles.js';

const ICI = fileURLToPath(new URL('.', import.meta.url));
const code = (chemin: string) => readFileSync(join(ICI, chemin), 'utf8');

describe('F1.1 — le prix (RA-3)', () => {
  it('s’écrit avec des espaces de milliers à la frappe', () => {
    expect(saisiePrix('45000')).toBe('45 000');
    expect(saisiePrix('0045 000a')).toBe('45 000');
  });

  it('se lit en entier, dans les bornes', () => {
    expect(lirePrix('45 000')).toBe(45_000);
    expect(lirePrix('99')).toBeNull();
    expect(lirePrix('')).toBeNull();
    expect(lirePrix('60 000 000')).toBeNull();
  });

  it('s’affiche sans pouvoir se couper', () => {
    expect(formaterPrix(45_000)).toBe('45 000 Ar');
  });

  it('la quantité : de 0 à 9 999', () => {
    expect(lireQuantite('0')).toBe(0);
    expect(lireQuantite('10000')).toBeNull();
    expect(lireQuantite('')).toBeNull();
  });
});

describe('F1.1 — « Enregistrer » (design §2)', () => {
  const base = { nom: 'Robe', prix: '45 000', photosPretes: 1, photosEnCours: 0 };
  it('allumé pour un brouillon utile', () => {
    expect(peutEnregistrer(base)).toBe(true);
  });
  it('éteint sans photo, pendant un envoi, sans nom ou sans prix', () => {
    expect(peutEnregistrer({ ...base, photosPretes: 0 })).toBe(false);
    expect(peutEnregistrer({ ...base, photosEnCours: 1 })).toBe(false);
    expect(peutEnregistrer({ ...base, nom: '  ' })).toBe(false);
    expect(peutEnregistrer({ ...base, prix: '' })).toBe(false);
  });
});

describe('F1.1 — RA-5, le recadrage sur le téléphone', () => {
  it('le carré centré d’une photo en paysage ou en portrait', () => {
    expect(recadrage(4000, 3000)).toEqual({ originX: 500, originY: 0, width: 3000, height: 3000 });
    expect(recadrage(1080, 1920)).toEqual({ originX: 0, originY: 420, width: 1080, height: 1080 });
  });
});

describe('F1.1 — D2, la file d’envoi des photos', () => {
  const avec = (...cles: string[]) =>
    cles.reduce<FilePhotos>(
      (f, cle) => reduirePhotos(f, { type: 'ajouter', cle, apercu: `file://${cle}` }),
      [],
    );

  it('une photo à la fois, dans l’ordre', () => {
    let f = avec('a', 'b');
    expect(prochaine(f)?.cle).toBe('a');
    f = reduirePhotos(f, { type: 'demarrer', cle: 'a' });
    expect(prochaine(f)).toBeNull();
    f = reduirePhotos(f, { type: 'reussir', cle: 'a', id: 'id-a' });
    expect(prochaine(f)?.cle).toBe('b');
  });

  it('une photo échouée ne bloque pas les suivantes, et se renvoie sous sa clé', () => {
    let f = reduirePhotos(avec('a', 'b'), { type: 'demarrer', cle: 'a' });
    f = reduirePhotos(f, { type: 'echouer', cle: 'a' });
    expect(prochaine(f)?.cle).toBe('b');
    f = reduirePhotos(f, { type: 'renvoyer', cle: 'a' });
    expect(f.find((p) => p.cle === 'a')?.etat).toBe('attente');
  });

  it('les identifiants envoyés suivent l’ordre de la fiche ; « Mettre en premier »', () => {
    let f = avec('a', 'b');
    f = reduirePhotos(f, { type: 'reussir', cle: 'a', id: '1' });
    f = reduirePhotos(f, { type: 'reussir', cle: 'b', id: '2' });
    f = reduirePhotos(f, { type: 'premiere', cle: 'b' });
    expect(idsEnvoyes(f)).toEqual(['2', '1']);
    expect(enCours(f)).toBe(0);
  });

  it('une fiche rouverte charge ses photos déjà envoyées', () => {
    const f = reduirePhotos([], { type: 'charger', photos: [{ id: 'x', apercu: 'u' }] });
    expect(idsEnvoyes(f)).toEqual(['x']);
  });
});

describe('F1.1 — RA-2, la phrase de publication', () => {
  it('dit ce qui manque, dans l’ordre de la fiche', () => {
    expect(phrasePourPublier(LIBELLES_ARTICLE.fr, ['photo', 'category'])).toBe(
      'Pour mettre en ligne, il manque : une photo, une catégorie.',
    );
    expect(phrasePourPublier(LIBELLES_ARTICLE.fr, [])).toBeNull();
  });

  it('les deux langues ont les mêmes clés', () => {
    expect(Object.keys(LIBELLES_ARTICLE.mg).sort()).toEqual(
      Object.keys(LIBELLES_ARTICLE.fr).sort(),
    );
  });
});

describe('F1.1 — C1, jamais la photo de détail dans une liste', () => {
  it('« Mes articles » n’affiche que l’adresse « liste » rendue par le serveur', () => {
    const c = code('ecrans/EcranMesArticles.tsx');
    expect(c).not.toMatch(/urls\.detail|\.detail\b/);
  });
});
