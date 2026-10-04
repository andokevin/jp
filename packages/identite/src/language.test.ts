/** F0.8 — le choix de langue, sans écran */
import { describe, expect, it } from 'vitest';

import { Offline } from './api.js';
import { ApiRequestFailed } from './http.js';
import { initialScreenLanguage, isScreenLanguage, LanguageClient, syncAfter } from './language.js';
import { LANGUAGE_LABELS } from './language-labels.js';
import { SCREEN_LANGUAGES } from './labels.js';

describe('F0.8 — la langue au lancement', () => {
  it.each([
    [['mg-MG', 'fr-FR'], null, 'mg'],
    [['fr-FR'], null, 'fr'],
    [['fr-MG', 'mg-MG'], null, 'fr'],
    [['en-US', 'fr-FR'], null, 'fr'],
    [['en-US'], null, 'mg'],
    [[], null, 'mg'],
    [['de-DE'], null, 'mg'],
    [['fr-FR'], 'mg', 'mg'],
    [['mg-MG'], 'fr', 'fr'],
    [['fr-FR'], 'en', 'fr'],
    [['en-US'], 'n’importe', 'mg'],
  ] as const)('appareil %j, mémorisé %s → %s', (tags, memorisee, attendu) => {
    expect(initialScreenLanguage(tags, memorisee)).toBe(attendu);
  });

  it('seules mg et fr sont des langues d’écran', () => {
    expect(SCREEN_LANGUAGES).toEqual(['mg', 'fr']);
    expect(isScreenLanguage('en')).toBe(false);
  });
});

describe('F0.8 — l’envoi au compte', () => {
  it('succès → rien à faire ; hors ligne → en attente ; refus → échec', () => {
    expect(syncAfter(null)).toBe('idle');
    expect(syncAfter(new Offline('x'))).toBe('pending');
    expect(syncAfter(new ApiRequestFailed(500, null))).toBe('failed');
    expect(syncAfter(new ApiRequestFailed(400, null))).toBe('failed');
  });

  it('un 401 abandonne l’envoi : il ne sera pas rejoué dans le compte suivant', () => {
    expect(syncAfter(new ApiRequestFailed(401, null))).toBe('idle');
  });

  it('PUT /moi/langue avec la langue et la clé', async () => {
    const appels: { method: string | undefined; body: unknown; url: string }[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      appels.push({ url, method: init?.method, body: JSON.parse(String(init?.body)) });
      return { ok: true, status: 200, json: async () => ({ langue: 'fr' }) } as Response;
    }) as unknown as typeof fetch;
    expect(await new LanguageClient({ base: '', fetch: f }).save('fr')).toEqual({ langue: 'fr' });
    expect(appels[0]).toEqual({ url: '/moi/langue', method: 'PUT', body: { langue: 'fr' } });
  });
});

describe('F0.8 — les libellés', () => {
  it('mêmes clés ; les noms de langue identiques dans les deux catalogues', () => {
    expect(Object.keys(LANGUAGE_LABELS.mg).sort()).toEqual(Object.keys(LANGUAGE_LABELS.fr).sort());
    expect(LANGUAGE_LABELS.mg.languageNameOf).toEqual(LANGUAGE_LABELS.fr.languageNameOf);
    expect(LANGUAGE_LABELS.fr.languageNameOf).toEqual({ mg: 'Malagasy', fr: 'Français' });
  });

  it('l’annonce nomme la langue du catalogue qui la porte', () => {
    expect(LANGUAGE_LABELS.fr.languageChangedA11y).toMatch(/français/);
    expect(LANGUAGE_LABELS.mg.languageChangedA11y).toMatch(/malagasy/);
  });

  it.each(['languageTitle', 'languageEntry', 'languageRetry', 'languageSwitchA11y'] as const)(
    '%s tient dans 1,3 × le français',
    (k) => {
      expect(LANGUAGE_LABELS.mg[k].length / LANGUAGE_LABELS.fr[k].length).toBeLessThanOrEqual(1.3);
    },
  );
});
