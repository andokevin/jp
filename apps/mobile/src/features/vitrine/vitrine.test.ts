/** F1.11 — la vitrine côté écran : libellés, chiffres, mémoire, client public. */
import { describe, expect, it } from 'vitest';
import type { storefront } from '@jp/contracts';

import { ClientVitrine } from './api.js';
import { LIBELLES_VITRINE } from './libelles.js';
import {
  ajouterPage,
  colonnes,
  depuis,
  initiale,
  lienVitrine,
  MemoireFiches,
  quandDirect,
  MemoireVitrines,
  uneDecimale,
} from './vue.js';

const fr = LIBELLES_VITRINE.fr;

const entete = (o: Partial<storefront.StorefrontHeader> = {}): storefront.StorefrontHeader => ({
  boutique: { id: 'b1', nom: 'Miora', slug: 'miora', logoUrl: null, verifiee: true },
  description: null,
  createdAt: '2026-09-12T10:00:00.000Z',
  salesOpen: true,
  trustScore: null,
  salesCount: 0,
  rating: { average: null, count: 0 },
  followersCount: 1240,
  averageShippingDelayH: 40,
  shippingDelay: { hours: 40, days: 2, source: 'measured', sample: 5 },
  live: { now: null, next: null },
  ...o,
});

describe('F1.11 — libellés', () => {
  it('le malgache a toutes les clés du français, et douze mois', () => {
    const cles = (l: object) => Object.keys(l).sort();
    expect(cles(LIBELLES_VITRINE.mg)).toEqual(cles(fr));
    expect(cles(LIBELLES_VITRINE.mg.onglets)).toEqual(cles(fr.onglets));
    expect(LIBELLES_VITRINE.mg.mois).toHaveLength(12);
  });
});

describe('F1.11 — l’en-tête (design §1, RV-7)', () => {
  it('sans vente ni avis : « Nouvelle boutique », jamais un score de 0', () => {
    const [note, abonnes, delai] = colonnes(fr, entete());
    expect(note).toMatchObject({ valeur: '—', legende: 'Nouvelle boutique' });
    expect(abonnes?.valeur).toMatch(/^1\s?240$/);
    expect(delai).toMatchObject({ valeur: '2 jours', legende: 'd’expédition' });
  });

  it('avec des avis : la moyenne à la virgule, le nombre ; un jour au singulier', () => {
    const [note, , delai] = colonnes(
      fr,
      entete({
        rating: { average: 4.8, count: 126 },
        shippingDelay: { hours: 5, days: 1, source: 'measured', sample: 4 },
      }),
    );
    expect(note).toEqual({ valeur: '4,8 ★', legende: '126 avis', lu: '4,8 sur 5, 126 avis' });
    expect(delai?.valeur).toBe('1 jour');
    expect(colonnes(fr, entete({ shippingDelay: null }))[2]?.valeur).toBe('—');
  });

  it('« Sur JP depuis septembre 2026 » ; l’initiale sans accent ; le lien lisible', () => {
    expect(depuis(fr, '2026-09-12T10:00:00.000Z')).toBe('Sur JP depuis septembre 2026');
    expect(initiale('  éclat de Tana')).toBe('E');
    expect(initiale('***')).toBe('J');
    expect(lienVitrine('miora-boutique')).toBe('https://jp.mg/b/miora-boutique');
  });
});

describe('F1.19 — le prochain direct (design §2)', () => {
  it('le jour dans les 7 jours, la date au-delà', () => {
    const maintenant = new Date(2026, 9, 1, 10, 0); // jeudi 1er octobre
    expect(quandDirect(fr, new Date(2026, 9, 2, 18, 0).toISOString(), maintenant)).toBe(
      'demain 18:00',
    );
    expect(quandDirect(fr, new Date(2026, 9, 12, 18, 30).toISOString(), maintenant)).toBe(
      '12/10 · 18:30',
    );
    // Revue — jours de calendrier : aujourd'hui, demain, et le même jour de
    // la semaine suivante n'est pas « jeudi ».
    expect(quandDirect(fr, new Date(2026, 9, 1, 18, 0).toISOString(), maintenant)).toBe(
      'aujourd’hui 18:00',
    );
    expect(quandDirect(fr, new Date(2026, 9, 3, 9, 0).toISOString(), maintenant)).toBe(
      'samedi 09:00',
    );
    expect(quandDirect(fr, new Date(2026, 9, 8, 9, 0).toISOString(), maintenant)).toBe(
      '08/10 · 09:00',
    );
  });

  it('les sept jours dans les deux langues', () => {
    expect(LIBELLES_VITRINE.mg.joursSemaine).toHaveLength(7);
    expect(fr.joursSemaine).toHaveLength(7);
  });
});

describe('F1.11 — mémoire et pages', () => {
  const v = (id: string, slug: string): storefront.Storefront => ({
    header: entete({ boutique: { id, nom: 'M', slug, logoUrl: null, verifiee: false } }),
    articles: { elements: [], curseurSuivant: null },
    promotions: [],
  });

  it('hors ligne : retrouvée par l’identifiant comme par le slug ; bornée', () => {
    const m = new MemoireVitrines(2);
    m.garder('miora', v('b1', 'miora'));
    expect(m.retrouver('b1')?.header.boutique.slug).toBe('miora');
    m.garder('b2', v('b2', 'deux'));
    m.garder('b3', v('b3', 'trois'));
    m.garder('b4', v('b4', 'quatre'));
    expect(m.retrouver('miora')).toBeNull();
    expect(m.retrouver('quatre')).not.toBeNull();
  });

  it('revue — une vitrine relue repasse en tête : ses deux adresses survivent', () => {
    const m = new MemoireVitrines(2);
    m.garder('miora', v('b1', 'miora'));
    m.garder('b2', v('b2', 'deux'));
    m.garder('b1', v('b1', 'miora'));
    m.garder('b3', v('b3', 'trois'));
    m.garder('b4', v('b4', 'quatre'));
    // Trois adresses au plus par boutique (demandée, identifiant, slug) :
    // la plus ancienne sortie est « deux », pas « miora » relue entre-temps.
    expect(m.retrouver('miora')).not.toBeNull();
    expect(m.retrouver('b1')).not.toBeNull();
    expect(m.retrouver('deux')).toBeNull();
  });

  it('revue — les fiches hors ligne : bornées, la plus ancienne sort', () => {
    const m = new MemoireFiches(1);
    const f = (id: string) => ({ id }) as never;
    m.garder(f('a'));
    m.garder(f('b'));
    expect(m.retrouver('a')).toBeNull();
    expect(m.retrouver('b')).not.toBeNull();
  });

  it('une décimale à la virgule, sans flottant affiché', () => {
    expect(uneDecimale(4.25)).toBe('4,3');
    expect(uneDecimale(5)).toBe('5,0');
  });

  it('une page relue n’ajoute pas de doublon', () => {
    const a = [{ id: '1' }, { id: '2' }];
    expect(ajouterPage(a, [{ id: '2' }, { id: '3' }]).map((x) => x.id)).toEqual(['1', '2', '3']);
  });
});

describe('F1.11 — ClientVitrine', () => {
  it('n’envoie aucun jeton ni session : la réponse est la même pour tout le monde', async () => {
    const appels: RequestInit[] = [];
    const f = (async (_u: string, init: RequestInit) => {
      appels.push(init);
      return new Response(JSON.stringify({ elements: [], curseurSuivant: null }), { status: 200 });
    }) as unknown as typeof fetch;
    const urls: string[] = [];
    const g = (async (u: string, init: RequestInit) => {
      urls.push(u);
      return f(u, init);
    }) as unknown as typeof fetch;
    await new ClientVitrine({ base: 'https://api', fetch: g }).avis('miora', 'abc');
    const h = appels[0]!.headers as Record<string, string>;
    expect(h['Authorization']).toBeUndefined();
    expect(h['X-Guest-Session']).toBeUndefined();
    expect(urls[0]).toBe('https://api/boutiques/miora/avis?curseur=abc');
  });
});
