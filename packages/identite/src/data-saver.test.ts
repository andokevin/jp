/** F0.9 — l'économie de données, sans écran */
import { describe, expect, it } from 'vitest';

import {
  bannerVisible,
  DATA_SAVER_BANNER_SILENCE_MS,
  DataSaverClient,
  isSlowNetwork,
  needsSync,
  syncStamp,
} from './data-saver.js';
import { DATA_SAVER_LABELS } from './data-saver-labels.js';

describe('F0.9 — réseau lent (RE-5)', () => {
  it.each([
    [{ type: 'cellular', details: { cellularGeneration: '2g' } }, true],
    [{ type: 'cellular', details: { cellularGeneration: '3g' } }, true],
    [{ type: 'cellular', details: { cellularGeneration: '4g' } }, false],
    [{ type: 'cellular', details: { cellularGeneration: null } }, false],
    [{ type: 'wifi', details: null }, false],
    [{ type: null }, false],
  ])('%j → %s', (etat, lent) => {
    expect(isSlowNetwork(etat)).toBe(lent);
  });
});

describe('F0.9 — le bandeau (RE-3, RE-4)', () => {
  const base = { actif: false, horsLigne: false, lent: true, tuJusquA: null, maintenant: 1_000 };

  it('réseau lent, mode inactif, jamais tu : visible', () => {
    expect(bannerVisible(base)).toBe(true);
  });

  it('mode actif, hors ligne ou réseau rapide : caché', () => {
    expect(bannerVisible({ ...base, actif: true })).toBe(false);
    expect(bannerVisible({ ...base, horsLigne: true })).toBe(false);
    expect(bannerVisible({ ...base, lent: false })).toBe(false);
  });

  it('tu 24 h, puis de retour', () => {
    const tu = base.maintenant + DATA_SAVER_BANNER_SILENCE_MS;
    expect(bannerVisible({ ...base, tuJusquA: tu })).toBe(false);
    expect(bannerVisible({ ...base, tuJusquA: tu, maintenant: tu })).toBe(true);
  });
});

describe('F0.9 — copie sur le compte (RE-6)', () => {
  it('rien sans compte ; à envoyer tant que la dernière copie n’est pas celle-ci', () => {
    expect(needsSync(null, true, null)).toBe(false);
    expect(needsSync('a@jp.mg', true, null)).toBe(true);
    expect(needsSync('a@jp.mg', true, syncStamp('a@jp.mg', true))).toBe(false);
    expect(needsSync('a@jp.mg', false, syncStamp('a@jp.mg', true))).toBe(true);
  });

  it('une copie faite pour un compte ne vaut pas pour un autre (téléphone prêté)', () => {
    expect(needsSync('b@jp.mg', true, syncStamp('a@jp.mg', true))).toBe(true);
  });

  it('PUT /moi/economie-donnees', async () => {
    const appels: { url: string; method: string | undefined; body: unknown }[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      appels.push({ url, method: init?.method, body: JSON.parse(String(init?.body)) });
      return { ok: true, status: 200, json: async () => ({ actif: true }) } as Response;
    }) as unknown as typeof fetch;
    expect(await new DataSaverClient({ base: '', fetch: f }).save(true)).toEqual({ actif: true });
    expect(appels[0]).toEqual({
      url: '/moi/economie-donnees',
      method: 'PUT',
      body: { actif: true },
    });
  });
});

describe('F0.9 — les libellés', () => {
  it('mêmes clés, rien de vide', () => {
    const [mg, fr] = [DATA_SAVER_LABELS.mg, DATA_SAVER_LABELS.fr] as unknown as Record<
      string,
      string
    >[];
    expect(Object.keys(mg!).sort()).toEqual(Object.keys(fr!).sort());
    for (const k of Object.keys(fr!)) expect(mg![k]!.trim(), k).not.toBe('');
  });

  it.each([
    'dataSaverTitle',
    'dataSaverBannerActivate',
    'dataSaverBannerDone',
    'dataSaverBannerChange',
    'dataSaverBannerDismissA11y',
  ] as const)('%s tient dans 1,3 × le français', (k) => {
    expect(DATA_SAVER_LABELS.mg[k].length / DATA_SAVER_LABELS.fr[k].length).toBeLessThanOrEqual(
      1.3,
    );
  });
});
