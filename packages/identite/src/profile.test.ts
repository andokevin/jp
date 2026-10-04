/**
 * F0.5 — le profil acheteur, sans rendu
 *
 * Le réducteur et ses lectures portent toute la décision de l'écran : quand le
 * bouton s'allume, ce qu'un deuxième appui retire, quelle erreur s'affiche, où
 * aller après un refus. Le client est éprouvé sur un faux `fetch`.
 */
import { describe, expect, it } from 'vitest';
import { profile } from '@jp/contracts';

import { Offline } from './api.js';
import { ApiRequestFailed } from './http.js';
import { ProfileClient } from './profile-api.js';
import {
  BUDGET_RANGES,
  budgetChoice,
  budgetLabel,
  canSave,
  initialProfileState,
  invalidSections,
  isDirty,
  measureErrors,
  profileFailureOf,
  readMeasure,
  reduceProfile,
  sameProfile,
  sectionOfField,
  submittable,
  type ProfileEvent,
  type ProfileState,
} from './profile-flow.js';
import { PROFILE_LABELS } from './profile-labels.js';

const reponse = (profil: profile.BuyerProfile = profile.EMPTY_PROFILE) => ({
  prenom: 'Rasoa',
  photoUrl: null,
  profil,
});

const charge = (profil?: profile.BuyerProfile): ProfileState =>
  reduceProfile(initialProfileState, { type: 'load-ok', response: reponse(profil) });

const jouer = (s: ProfileState, ...evenements: ProfileEvent[]) =>
  evenements.reduce(reduceProfile, s);

describe('le bouton « Enregistrer » s’allume quand le brouillon diffère du serveur', () => {
  it('rien de chargé, ou rien de changé : éteint', () => {
    expect(canSave(initialProfileState)).toBe(false);
    expect(canSave(charge())).toBe(false);
  });

  it('un choix l’allume, le même choix retouché l’éteint', () => {
    const a = jouer(charge(), { type: 'pick-size', line: 'tailleHaut', band: 'M' });
    expect(a.draft.tailleHaut).toBe('M');
    expect(canSave(a)).toBe(true);
    const b = jouer(a, { type: 'pick-size', line: 'tailleHaut', band: 'M' });
    expect(b.draft.tailleHaut).toBeNull();
    expect(canSave(b)).toBe(false);
  });

  it('retirer puis remettre un style : pas « modifié » (les listes sont des ensembles)', () => {
    const s = jouer(
      charge({ ...profile.EMPTY_PROFILE, styles: ['wax', 'sport'] }),
      { type: 'toggle-style', style: 'wax' },
      { type: 'toggle-style', style: 'wax' },
    );
    expect(s.draft.styles).toEqual(['sport', 'wax']);
    expect(isDirty(s)).toBe(false);
  });

  it('hors ligne ou pendant l’envoi : éteint, même avec des changements', () => {
    const modifie = jouer(charge(), { type: 'pick-shoe', size: 38 });
    expect(canSave(jouer(modifie, { type: 'offline' }))).toBe(false);
    expect(canSave(jouer(modifie, { type: 'save-start' }))).toBe(false);
  });
});

describe('les couleurs : cinq au plus, on le dit au lieu de retirer', () => {
  it('le sixième appui ne coche rien et annonce la règle', () => {
    let s = charge();
    for (const c of ['noir', 'blanc', 'gris', 'beige', 'marron'] as const) {
      s = jouer(s, { type: 'toggle-color', color: c });
    }
    const apres = jouer(s, { type: 'toggle-color', color: 'rouge' });
    expect(apres.draft.couleurs).toHaveLength(5);
    expect(apres.draft.couleurs).not.toContain('rouge');
    expect(apres.notice).toBe('colors-max');
  });
});

describe('le budget : une tranche, ou une fourchette « personnalisée » gardée', () => {
  it('toucher une tranche la coche, la retoucher la retire', () => {
    const a = jouer(charge(), { type: 'pick-budget', range: BUDGET_RANGES[1]! });
    expect(budgetChoice(a.draft.budget)).toBe(1);
    expect(jouer(a, { type: 'pick-budget', range: BUDGET_RANGES[1]! }).draft.budget).toBeNull();
  });

  it('une fourchette qui n’est pas une tranche reste visible, comme « personnalisée »', () => {
    expect(budgetChoice({ min: 30_000, max: 80_000 })).toBe('custom');
    expect(budgetChoice(null)).toBeNull();
  });

  it('les libellés : « moins de », « à », « plus de », « personnalisé »', () => {
    const f = (n: number) => `${n} Ar`;
    expect(budgetLabel('fr', BUDGET_RANGES[0]!, f)).toBe('Moins de 20000 Ar');
    expect(budgetLabel('fr', BUDGET_RANGES[2]!, f)).toBe('50000 Ar à 100000 Ar');
    expect(budgetLabel('fr', BUDGET_RANGES[4]!, f)).toBe('Plus de 200000 Ar');
    expect(budgetLabel('fr', { min: 1, max: 2 }, f, true)).toBe('Personnalisé : 1 Ar à 2 Ar');
  });
});

describe('les mesures : du texte jusqu’à l’envoi', () => {
  it.each([
    ['', null],
    [' 74 ', 74],
    ['40', 40],
    ['200', 200],
    ['39', 'invalid'],
    ['201', 'invalid'],
    ['7a', 'invalid'],
    ['74.5', 'invalid'],
  ])('« %s » → %s', (texte, attendu) => {
    expect(readMeasure(texte)).toBe(attendu);
  });

  it('une mesure en cours de frappe n’affiche pas d’erreur tant qu’on ne quitte pas le champ', () => {
    const s = jouer(charge(), { type: 'type-measure', key: 'taille', text: '7' });
    expect(measureErrors(s)).toEqual([]);
    expect(measureErrors(jouer(s, { type: 'blur-measure', key: 'taille' }))).toEqual(['taille']);
  });

  it('« Enregistrer » avec une mesure fausse : rien ne part, la section est désignée', () => {
    const s = jouer(
      charge(),
      { type: 'type-measure', key: 'hanches', text: '12' },
      { type: 'save-blocked' },
    );
    expect(submittable(s).invalid).toEqual(['hanches']);
    expect(measureErrors(s)).toEqual(['hanches']);
    expect(invalidSections(s)).toEqual(['measures']);
    expect(s.notice).toBe('invalid');
  });
});

describe('les réponses du serveur', () => {
  it('enregistré : la réponse devient la référence ET le brouillon', () => {
    const complet = { ...profile.EMPTY_PROFILE, tailleHaut: 'M' as const, pointure: 38 };
    const s = jouer(
      charge(),
      { type: 'pick-size', line: 'tailleHaut', band: 'M' },
      { type: 'pick-shoe', size: 38 },
      { type: 'save-start' },
      { type: 'saved', response: reponse(complet) },
    );
    expect(isDirty(s)).toBe(false);
    expect(s.notice).toBe('saved');
    expect(s.server?.profil).toEqual(complet);
  });

  it('une relecture n’écrase pas un brouillon en cours, seulement la référence', () => {
    const touche = jouer(charge(), { type: 'pick-morphology', value: 'round' });
    const relu = jouer(touche, { type: 'load-ok', response: reponse() });
    expect(relu.draft.morphologie).toBe('round');
  });

  it('un 400 qui nomme ses champs : les sections, dans l’ordre de l’écran', () => {
    const erreur = new ApiRequestFailed(400, {
      code: 'REQUETE_INVALIDE',
      message: 'm',
      champs: { couleurs: 'x', 'mesures.taille': 'y', pointure: 'z' },
    });
    const echec = profileFailureOf(erreur);
    expect(echec).toEqual({ kind: 'invalid', sections: ['sizes', 'measures', 'colors'] });
    const s = jouer(charge(), { type: 'save-start' }, { type: 'save-failed', failure: echec });
    expect(invalidSections(s)).toEqual(['sizes', 'measures', 'colors']);
  });

  it('hors ligne : l’état le retient ; une panne garde son message', () => {
    expect(profileFailureOf(new Offline('x'))).toEqual({ kind: 'offline' });
    expect(profileFailureOf(new ApiRequestFailed(500, null))).toEqual({
      kind: 'other',
      message: '',
    });
  });

  it('un chargement raté sans rien à montrer : loadFailed ; avec un profil : non', () => {
    const echec = { type: 'load-failed', failure: { kind: 'other', message: '' } } as const;
    expect(jouer(initialProfileState, echec).loadFailed).toBe(true);
    expect(jouer(charge(), echec).loadFailed).toBe(false);
  });

  it('chaque champ du contrat appartient à une section', () => {
    for (const champ of Object.keys(profile.EMPTY_PROFILE)) {
      if (champ === 'categories') continue; // pas de section F0.5 : repris de F0.1
      expect(sectionOfField(champ), champ).not.toBeNull();
    }
  });
});

describe('sameProfile', () => {
  it('distingue un budget, une mesure, une couleur', () => {
    const a = profile.EMPTY_PROFILE;
    expect(sameProfile(a, a)).toBe(true);
    expect(sameProfile(a, { ...a, budget: { min: 0, max: 20_000 } })).toBe(false);
    expect(sameProfile(a, { ...a, mesures: { ...a.mesures, taille: 70 } })).toBe(false);
    expect(sameProfile(a, { ...a, couleurs: ['noir'] })).toBe(false);
  });
});

describe('ProfileClient', () => {
  it('GET puis PUT : chemin, méthode, jeton lu à chaque appel, clé sur l’écriture', async () => {
    const appels: {
      url: string;
      method: string;
      headers: Record<string, string>;
      body?: unknown;
    }[] = [];
    let jeton = 'a';
    const f = (async (url: string, init: RequestInit) => {
      appels.push({
        url,
        method: init.method ?? 'GET',
        headers: init.headers as Record<string, string>,
        ...(init.body ? { body: JSON.parse(init.body as string) } : {}),
      });
      return new Response(JSON.stringify(reponse()), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new ProfileClient({ base: 'https://api', fetch: f, token: () => jeton });

    await client.status();
    jeton = 'b';
    await client.save(profile.EMPTY_PROFILE);

    expect(appels.map((a) => [a.method, a.url])).toEqual([
      ['GET', 'https://api/moi/profil'],
      ['PUT', 'https://api/moi/profil'],
    ]);
    expect(appels[0]!.headers['Authorization']).toBe('Bearer a');
    expect(appels[1]!.headers['Authorization']).toBe('Bearer b');
    expect(appels[0]!.headers['Idempotency-Key']).toBeUndefined();
    expect(appels[1]!.headers['Idempotency-Key']).toBeTruthy();
    expect(appels[1]!.body).toEqual(profile.EMPTY_PROFILE);
  });

  it('une réponse hors contrat est refusée avant d’atteindre l’écran', async () => {
    const f = (async () =>
      new Response(JSON.stringify({ ...reponse(), profil: { tailleHaut: '38' } }), {
        status: 200,
      })) as unknown as typeof fetch;
    await expect(new ProfileClient({ base: '', fetch: f }).status()).rejects.toThrow();
  });
});

describe('les libellés', () => {
  it('FR et MG ont les mêmes clés, aucun libellé vide', () => {
    const cles = (o: object): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === 'object' ? cles(v).map((c) => `${k}.${c}`) : [k],
      );
    expect(cles(PROFILE_LABELS.mg)).toEqual(cles(PROFILE_LABELS.fr));
    for (const langue of ['fr', 'mg'] as const) {
      const vides = cles(PROFILE_LABELS[langue]).filter((c) => {
        const v = c
          .split('.')
          .reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], PROFILE_LABELS[langue]);
        return typeof v !== 'string' || v.trim() === '';
      });
      expect(vides, langue).toEqual([]);
    }
  });

  it('chaque valeur fermée du contrat a son libellé', () => {
    for (const langue of ['fr', 'mg'] as const) {
      const t = PROFILE_LABELS[langue];
      expect(Object.keys(t.morphologies).sort()).toEqual([...profile.MORPHOLOGIES].sort());
      expect(Object.keys(t.styles).sort()).toEqual([...profile.STYLES].sort());
      expect(Object.keys(t.colors).sort()).toEqual([...profile.COLORS].sort());
    }
  });
});
