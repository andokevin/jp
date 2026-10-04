/** F0.12 — l'écran « Personnes bloquées », sans écran */
import { describe, expect, it } from 'vitest';
import type { block } from '@jp/contracts';

import { BlockClient } from './block-api.js';
import {
  canLoadMore,
  canUnblock,
  isEmpty,
  initialBlockListState,
  reduceBlockList,
  type BlockListAction,
  type BlockListState,
} from './block-flow.js';
import { BLOCK_LABELS, blockedName, blockedSince } from './block-labels.js';

const u = (n: number): block.BlockedUser => ({
  userId: `00000000-0000-4000-8000-00000000000${n}`,
  firstName: `P${n}`,
  deleted: false,
  blockedAt: 1_800_000_000_000 - n,
});
const page = (els: block.BlockedUser[], suite: string | null = null): block.BlockList => ({
  elements: els,
  curseurSuivant: suite,
});
const suite = (s: BlockListState, ...a: BlockListAction[]) => a.reduce(reduceBlockList, s);
const ids = (s: BlockListState) => s.items.map((e) => e.userId);

describe('F0.12 — chargement', () => {
  it('chargement → prêt, avec le curseur de suite', () => {
    const s = suite(
      initialBlockListState,
      { type: 'load-start' },
      {
        type: 'load-ok',
        page: page([u(1), u(2)], 'c'),
      },
    );
    expect(s.status).toBe('ready');
    expect(ids(s)).toEqual([u(1).userId, u(2).userId]);
    expect(canLoadMore(s)).toBe(true);
  });

  it('un échec sans rien d’affiché → erreur ; avec une liste → elle reste', () => {
    expect(suite(initialBlockListState, { type: 'load-failed' }).status).toBe('failed');
    const prete = suite(initialBlockListState, { type: 'load-ok', page: page([u(1)]) });
    expect(suite(prete, { type: 'load-start' }, { type: 'load-failed' })).toMatchObject({
      status: 'ready',
      items: [u(1)],
    });
  });

  it('la page suivante s’ajoute sans doublon', () => {
    const s = suite(
      initialBlockListState,
      { type: 'load-ok', page: page([u(1), u(2)], 'c') },
      { type: 'more-start' },
      { type: 'more-ok', page: page([u(2), u(3)]) },
    );
    expect(ids(s)).toEqual([u(1), u(2), u(3)].map((e) => e.userId));
    expect(canLoadMore(s)).toBe(false);
  });

  it('hors ligne : ni page suivante, ni déblocage', () => {
    const s = suite(
      initialBlockListState,
      { type: 'load-ok', page: page([u(1)], 'c') },
      { type: 'offline' },
    );
    expect(canLoadMore(s)).toBe(false);
    expect(canUnblock(s)).toBe(false);
    expect(canUnblock(suite(s, { type: 'online' }))).toBe(true);
  });
});

describe('F0.12 — débloquer', () => {
  const prete = suite(initialBlockListState, {
    type: 'load-ok',
    page: page([u(1), u(2), u(3)]),
  });

  it('la ligne part tout de suite, et ne revient pas après succès', () => {
    const s = suite(prete, { type: 'unblock-start', userId: u(2).userId });
    expect(ids(s)).toEqual([u(1).userId, u(3).userId]);
    const fini = suite(s, { type: 'unblock-ok', userId: u(2).userId });
    expect(ids(fini)).toEqual([u(1).userId, u(3).userId]);
    expect(fini.removed.size).toBe(0);
  });

  it('un échec la remet à SA place, avec un message', () => {
    const s = suite(
      prete,
      { type: 'unblock-start', userId: u(2).userId },
      { type: 'unblock-failed', userId: u(2).userId },
    );
    expect(ids(s)).toEqual([u(1), u(2), u(3)].map((e) => e.userId));
    expect(s.notice).toBe('unblock-failed');
  });

  it('deux échecs croisés : chaque ligne revient à SA place (ordre du serveur)', () => {
    const s = suite(
      prete,
      { type: 'unblock-start', userId: u(1).userId },
      { type: 'unblock-start', userId: u(2).userId },
      { type: 'unblock-failed', userId: u(1).userId },
      { type: 'unblock-failed', userId: u(2).userId },
    );
    expect(ids(s)).toEqual([u(1), u(2), u(3)].map((e) => e.userId));
  });

  it('une lecture revenue APRÈS le succès du déblocage ne fait pas revenir la ligne', () => {
    const s = suite(
      prete,
      { type: 'load-start' },
      { type: 'unblock-start', userId: u(2).userId },
      { type: 'unblock-ok', userId: u(2).userId },
      { type: 'load-ok', page: page([u(1), u(2), u(3)]) },
    );
    expect(ids(s)).toEqual([u(1).userId, u(3).userId]);
  });

  it('une lecture partie avant le déblocage ne fait pas revenir la ligne', () => {
    const s = suite(
      prete,
      { type: 'unblock-start', userId: u(2).userId },
      { type: 'load-ok', page: page([u(1), u(2), u(3)]) },
    );
    expect(ids(s)).toEqual([u(1).userId, u(3).userId]);
  });
});

describe('F0.12 — messages et état vide', () => {
  it('le message d’échec de la suite part à la tentative suivante', () => {
    const s = suite(
      initialBlockListState,
      { type: 'load-ok', page: page([u(1)], 'c') },
      { type: 'more-start' },
      { type: 'more-failed' },
    );
    expect(s.notice).toBe('more-failed');
    expect(suite(s, { type: 'more-start' }).notice).toBeNull();
  });

  it('vide seulement s’il n’y a plus rien derrière', () => {
    const avecSuite = suite(initialBlockListState, { type: 'load-ok', page: page([], 'c') });
    expect(isEmpty(avecSuite)).toBe(false);
    expect(isEmpty(suite(initialBlockListState, { type: 'load-ok', page: page([]) }))).toBe(true);
  });
});

describe('F0.12 — libellés', () => {
  const t = BLOCK_LABELS.fr;

  it('prénom, compte supprimé, compte sans prénom', () => {
    expect(blockedName({ firstName: 'Hanta', deleted: false }, t)).toBe('Hanta');
    expect(blockedName({ firstName: null, deleted: true }, t)).toBe('Compte supprimé');
    expect(blockedName({ firstName: null, deleted: false }, t)).toBe('Compte sans prénom');
  });

  it('la date, dans les deux langues, sans Intl', () => {
    const ms = new Date(2026, 9, 3, 12).getTime();
    expect(blockedSince(ms, BLOCK_LABELS.fr)).toBe('Depuis le 3 oct. 2026');
    expect(blockedSince(ms, BLOCK_LABELS.mg)).toBe("Hatramin'ny 3 Okt. 2026");
    const premier = new Date(2026, 0, 1, 12).getTime();
    expect(blockedSince(premier, BLOCK_LABELS.fr)).toBe('Depuis le 1er janv. 2026');
    expect(blockedSince(premier, BLOCK_LABELS.mg)).toBe("Hatramin'ny 1 Jan. 2026");
  });

  it('les deux langues ont les mêmes clés, douze mois chacune', () => {
    expect(Object.keys(BLOCK_LABELS.mg).sort()).toEqual(Object.keys(BLOCK_LABELS.fr).sort());
    expect(BLOCK_LABELS.fr.months).toHaveLength(12);
    expect(BLOCK_LABELS.mg.months).toHaveLength(12);
  });

  it('la confirmation dit que le commerce continue (RB-2)', () => {
    expect(t.confirmBody('Rivo')).toContain('commandes en cours continuent');
  });
});

describe('F0.12 — BlockClient', () => {
  function fauxFetch(statut: number, corps: unknown) {
    const appels: { url: string; method: string | undefined }[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      appels.push({ url, method: init?.method });
      return { ok: statut < 300, status: statut, json: async () => corps };
    }) as unknown as typeof fetch;
    return { f, appels };
  }

  it('PUT / DELETE sur l’adresse du blocage, GET avec le curseur', async () => {
    const id = u(1).userId;
    const a = fauxFetch(200, { userId: id, blockedAt: 1 });
    await new BlockClient({ base: '', fetch: a.f }).block(id);
    expect(a.appels[0]).toEqual({ url: `/moi/blocages/${id}`, method: 'PUT' });

    const b = fauxFetch(204, null);
    await new BlockClient({ base: '', fetch: b.f }).unblock(id);
    expect(b.appels[0]).toEqual({ url: `/moi/blocages/${id}`, method: 'DELETE' });

    const c = fauxFetch(200, { elements: [], curseurSuivant: null });
    await new BlockClient({ base: '', fetch: c.f }).list('a+b');
    expect(c.appels[0]).toEqual({ url: '/moi/blocages?curseur=a%2Bb', method: 'GET' });
  });
});
