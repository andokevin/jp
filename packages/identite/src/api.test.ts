/**
 * F0.1 — le client d'identité
 *
 * Ces tests ont vécu dans `apps/web`. Ils suivent le client, qui est partagé
 * depuis qu'on sait qu'il n'utilise que `fetch` : l'écran natif hérite donc
 * des trois garanties vérifiées ici — l'en-tête de langue, la clé
 * d'idempotence, et la distinction entre une coupure et un refus du serveur.
 */
import { describe, expect, it } from 'vitest';

import { auth, legal } from '@jp/contracts';
import { IdentityClient, Offline } from './api.js';

// ── Un faux `fetch`, injecté plutôt que simulé ───────────────────────────────
function fauxFetch(reponses: readonly { statut: number; body: unknown }[]) {
  const appels: { url: string; headers: Record<string, string>; body: unknown }[] = [];
  let i = 0;
  const f = (async (url: string | URL, init?: RequestInit) => {
    appels.push({
      url: String(url),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: JSON.parse(String(init?.body ?? 'null')),
    });
    const r = reponses[Math.min(i++, reponses.length - 1)] as { statut: number; body: unknown };
    return {
      ok: r.statut >= 200 && r.statut < 300,
      status: r.statut,
      json: async () => r.body,
    } as Response;
  }) as unknown as typeof fetch;
  return { f, appels };
}

const SESSION_NOUVELLE = {
  token: 'sess_9f2c',
  expiresAt: 1_800_000_000_000,
  user: {
    id: '0b8f4c1e-7c3a-4b1d-9f61-2a5e8c7d0a11',
    email: 'hanta.r@gmail.com',
    firstName: null,
    hasPassword: false,
    isNew: true,
  },
};

describe('F0.1 — le client d’identité', () => {
  it('annonce la langue et pose une clé d’idempotence', async () => {
    const { f, appels } = fauxFetch([{ statut: 202, body: { ok: true, expiresInS: 600 } }]);
    const client = new IdentityClient({
      base: 'https://api.jp.mg',
      language: 'mg',
      fetch: f,
      newKey: () => 'cle-fixe',
    });

    const r = await client.requestCode('hanta.r@gmail.com');

    expect(r.expiresInS).toBe(600);
    const appel = appels[0] as (typeof appels)[number];
    expect(appel.url).toBe('https://api.jp.mg/identite/otp/emettre');
    // Le serveur traduit lui-même ses messages : c'est cet en-tête, et lui
    // seul, qui fait revenir les erreurs en malgache.
    expect(appel.headers['Accept-Language']).toBe('mg');
    expect(appel.headers['Idempotency-Key']).toBe('cle-fixe');
  });

  it('appelle `fetch` avec le bon `this` — sinon tout ressemble à une coupure', async () => {
    // Régression vécue : `this.f = globalThis.fetch` puis `this.f(…)` lève
    // « Illegal invocation » dans un navigateur. Comme c'est un TypeError, le
    // client l'aurait pris pour une panne réseau et affiché le bandeau hors
    // ligne à quelqu'un de connecté. Ce faux `fetch` refuse le mauvais `this`,
    // exactement comme le fait la plateforme.
    const vrai = globalThis.fetch;
    let appeleCorrectement = false;
    globalThis.fetch = function (this: unknown) {
      if (this !== globalThis) throw new TypeError('Illegal invocation');
      appeleCorrectement = true;
      return Promise.resolve({
        ok: true,
        status: 202,
        json: async () => ({ ok: true, expiresInS: 600 }),
      } as Response);
    } as unknown as typeof fetch;

    try {
      const client = new IdentityClient({ base: 'https://api.jp.mg' });
      await expect(client.requestCode('hanta.r@gmail.com')).resolves.toMatchObject({ ok: true });
      expect(appeleCorrectement).toBe(true);
    } finally {
      globalThis.fetch = vrai;
    }
  });

  it('DISTINGUE une coupure réseau d’un refus du serveur', async () => {
    const coupe = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const client = new IdentityClient({ base: 'https://api.jp.mg', fetch: coupe });

    await expect(client.requestCode('hanta.r@gmail.com')).rejects.toBeInstanceOf(Offline);
  });

  it('une erreur AVANT l’envoi n’est pas une coupure : remontée telle quelle, rien n’est parti', async () => {
    // Le cas réel : React Native sans `crypto` global, la clé ne se tire pas.
    const { f, appels } = fauxFetch([{ statut: 200, body: {} }]);
    const client = new IdentityClient({
      base: 'https://api.jp.mg',
      fetch: f,
      newKey: () => {
        throw new ReferenceError("Property 'crypto' doesn't exist");
      },
    });

    const echec = client.requestCode('hanta.r@gmail.com');
    await expect(echec).rejects.toBeInstanceOf(ReferenceError);
    await expect(echec).rejects.not.toBeInstanceOf(Offline);
    expect(appels).toHaveLength(0);
  });

  it('remonte l’enveloppe d’erreur telle quelle, déjà traduite', async () => {
    const { f } = fauxFetch([
      { statut: 400, body: { code: 'OTP_INVALIDE', message: 'Diso ny kaody.' } },
    ]);
    const client = new IdentityClient({ base: 'https://api.jp.mg', language: 'mg', fetch: f });

    await expect(
      client.verifyCode({ email: 'hanta.r@gmail.com', code: '482153' }),
    ).rejects.toMatchObject({ code: 'OTP_INVALIDE' });
  });

  it('n’envoie le prénom que quand il y en a un', async () => {
    const { f, appels } = fauxFetch([{ statut: 200, body: SESSION_NOUVELLE }]);
    const client = new IdentityClient({ base: 'https://api.jp.mg', fetch: f });

    await client.verifyCode({ email: 'hanta.r@gmail.com', code: '482153' });
    expect(appels[0]?.body).toEqual({
      email: 'hanta.r@gmail.com',
      code: '482153',
      language: 'fr',
      // F13.7 — la version des conditions affichées sous « Recevoir le code ».
      termsVersion: legal.LEGAL_VERSION,
    });
  });

  it('envoie les clés du CONTRAT — `firstName` et `language`, pas leurs cousines', async () => {
    /*
     * Ce test naît d'un défaut que l'ancienne version de ce fichier
     * ENTÉRINAIT : le client envoyait `prenom` et `langue` là où
     * `verifyOtpSchema` attend `firstName` et `language`. Zod ignore les
     * champs inconnus, donc le serveur recevait une inscription sans prénom
     * et l'écran suivant le redemandait à chaque connexion.
     *
     * La faute était des deux côtés à la fois — le hook passait déjà
     * `firstName` à une signature qui lisait `prenom` — et c'est ce qui la
     * rendait invisible : chaque moitié avait l'air cohérente avec l'autre.
     */
    const { f, appels } = fauxFetch([{ statut: 200, body: SESSION_NOUVELLE }]);
    const client = new IdentityClient({ base: 'https://api.jp.mg', language: 'mg', fetch: f });

    await client.verifyCode({ email: 'hanta.r@gmail.com', code: '482153', firstName: 'Hanta' });

    expect(appels[0]?.body).toEqual({
      email: 'hanta.r@gmail.com',
      code: '482153',
      language: 'mg',
      termsVersion: legal.LEGAL_VERSION,
      firstName: 'Hanta',
    });
  });

  it('F0.10 — joint le jeton invité sous la clé du contrat, et seulement s’il est donné', async () => {
    const jeton = 'g'.repeat(43);
    const { f, appels } = fauxFetch([
      { statut: 200, body: SESSION_NOUVELLE },
      { statut: 200, body: SESSION_NOUVELLE },
    ]);
    const client = new IdentityClient({ base: '', fetch: f });
    await client.verifyCode({ email: 'hanta.r@gmail.com', code: '482153', guestToken: jeton });
    await client.verifyCode({ email: 'hanta.r@gmail.com', code: '482153' });
    expect(auth.verifyOtpSchema.parse(appels[0]?.body)).toMatchObject({ guestToken: jeton });
    expect(appels[1]?.body).not.toHaveProperty('guestToken');
  });

  it('pose le prénom avec le JETON, pas avec le code déjà consommé', async () => {
    /*
     * Le défaut que ce test ferme, et qui cassait TOUTE création de compte :
     * l'écran du prénom rappelait `verifyCode` avec le code à usage unique que
     * le serveur venait de consommer. Il répondait donc « Ce code a expiré.
     * Demandez-en un nouveau. » — un message faux, sur un écran où l'on n'avait
     * rien fait de mal, et le compte restait sans prénom.
     *
     * La session est déjà ouverte à ce stade : tout ce qui suit passe par le
     * jeton, et par la route de profil.
     */
    const { f, appels } = fauxFetch([
      {
        statut: 200,
        body: {
          id: '0b8f4c1e-7c3a-4b1d-9f61-2a5e8c7d0a11',
          email: 'hanta.r@gmail.com',
          firstName: 'Hanta',
          lastName: null,
        },
      },
    ]);
    const client = new IdentityClient({ base: 'https://api.jp.mg', fetch: f, newKey: () => 'k' });

    const profil = await client.updateProfile('sess_9f2c', { firstName: 'Hanta' });

    expect(profil.firstName).toBe('Hanta');
    const appel = appels[0] as (typeof appels)[number];
    expect(appel.url).toBe('https://api.jp.mg/identite/profil');
    expect(appel.body).toEqual({ firstName: 'Hanta' });
    expect(appel.headers['Authorization']).toBe('Bearer sess_9f2c');
    // La route est une écriture : elle exige sa clé, comme les autres.
    expect(appel.headers['Idempotency-Key']).toBe('k');
  });

  it('annonce le nom de l’appareil À L’OUVERTURE de session, seul moment où il compte', async () => {
    /*
     * Le serveur écrit ce libellé sur la ligne `session` au moment où elle
     * s'ouvre, et ne le relit jamais. Posé par le client général, sur les
     * requêtes suivantes, il arrive après la ligne qu'il devait nommer — et la
     * liste des appareils affiche « Mozilla/5.0 », le dérivé du `User-Agent`
     * que le serveur utilise faute de mieux. Ce qui ne distingue rien de rien
     * quand deux téléphones du stand sont connectés.
     */
    const { f, appels } = fauxFetch([{ statut: 200, body: SESSION_NOUVELLE }]);
    const client = new IdentityClient({
      base: 'https://api.jp.mg',
      fetch: f,
      deviceLabel: 'Navigateur Firefox',
    });

    await client.verifyCode({ email: 'hanta.r@gmail.com', code: '482153' });

    expect(appels[0]?.headers['X-Device-Label']).toBe('Navigateur Firefox');
  });

  it('n’envoie PAS d’en-tête d’appareil quand personne n’en fournit', async () => {
    // L'absence laisse le serveur se rabattre sur son dérivé. Un en-tête vide
    // serait pire : il nommerait la session « ».
    const { f, appels } = fauxFetch([{ statut: 202, body: { ok: true, expiresInS: 600 } }]);
    const client = new IdentityClient({ base: 'https://api.jp.mg', fetch: f });

    await client.requestCode('hanta.r@gmail.com');

    expect(appels[0]?.headers['X-Device-Label']).toBeUndefined();
  });

  it('demande un code de RE-VÉRIFICATION sous sa propre finalité', async () => {
    // `reverify` ne pouvait pas réutiliser `login` : le débit et l'audit
    // auraient mélangé « je me connecte » et « je prouve qui je suis », or
    // c'est la seconde question qu'on pose après une coupure contestée.
    const { f, appels } = fauxFetch([{ statut: 202, body: { ok: true, expiresInS: 600 } }]);
    const client = new IdentityClient({ base: 'https://api.jp.mg', fetch: f });

    await client.requestCode('hanta.r@gmail.com', 'reverify');

    expect(appels[0]?.body).toEqual({ email: 'hanta.r@gmail.com', purpose: 'reverify' });
  });

  it('fait tourner le jeton SANS en-tête d’autorisation — règle T-1/T-2', async () => {
    // Le secret voyage dans le CORPS : dans le cas nominal le jeton d'accès
    // vient d'expirer, et un en-tête finit dans les journaux d'accès des
    // mandataires.
    const jeton = `v1.4.${'a'.repeat(43)}`;
    const { f, appels } = fauxFetch([
      {
        statut: 200,
        body: {
          token: 'acces-2',
          expiresAt: 1_800_000_900_000,
          jetonRafraichissement: `v1.5.${'b'.repeat(43)}`,
          rafraichissementExpireLe: 1_800_777_000_000,
          sessionId: '0b8f4c1e-7c3a-4b1d-9f61-2a5e8c7d0a11',
        },
      },
    ]);
    const client = new IdentityClient({ base: 'https://api.jp.mg', fetch: f });

    const r = await client.refresh(jeton);

    expect(r.token).toBe('acces-2');
    expect(appels[0]?.url).toBe('https://api.jp.mg/identite/rafraichir');
    expect(appels[0]?.body).toEqual({ jetonRafraichissement: jeton });
    expect(appels[0]?.headers['Authorization']).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// F0.1 · data-saver header — the opt-in signal
// ─────────────────────────────────────────────────────────────────────────────

describe('F0.14 — Retry-After', () => {
  it('un 429 remonte avec `retryAfterS` lu dans l’en-tête', async () => {
    const f = (async () => ({
      ok: false,
      status: 429,
      headers: new Headers({ 'Retry-After': '42' }),
      json: async () => ({ code: 'OTP_DEBIT_DEPASSE', message: 'Trop de demandes.' }),
    })) as unknown as typeof fetch;
    await expect(
      new IdentityClient({ base: '', fetch: f, newKey: () => 'k' }).requestCode('a@jp.mg'),
    ).rejects.toMatchObject({ code: 'OTP_DEBIT_DEPASSE', retryAfterS: 42 });
  });

  it('un 503 avec Retry-After n’est pas un refus de débit', async () => {
    const f = (async () => ({
      ok: false,
      status: 503,
      headers: new Headers({ 'Retry-After': '42' }),
      json: async () => ({ code: 'INDISPONIBLE', message: 'Indisponible.' }),
    })) as unknown as typeof fetch;
    const erreur = await new IdentityClient({ base: '', fetch: f, newKey: () => 'k' })
      .requestCode('a@jp.mg')
      .catch((e: unknown) => e);
    expect(erreur).not.toHaveProperty('retryAfterS');
  });
});

describe('IdentityClient — data-saver header', () => {
  it('when dataSaver:true, sends X-Data-Saver:1 on requestCode', async () => {
    const { f, appels } = fauxFetch([{ statut: 202, body: { ok: true, expiresInS: 600 } }]);
    const client = new IdentityClient({
      base: 'https://api.jp.mg',
      fetch: f,
      newKey: () => 'k',
      dataSaver: true,
    });

    await client.requestCode('hanta.r@gmail.com');

    expect(appels[0]?.headers['X-Data-Saver']).toBe('1');
  });

  it('when dataSaver:false, the header is ABSENT (not `0`, not empty)', async () => {
    // The absence itself is the signal — a server that reads any header
    // presence as "enable" would be tricked by `X-Data-Saver: 0`. We assert
    // the property does not exist on the sent headers.
    const { f, appels } = fauxFetch([{ statut: 202, body: { ok: true, expiresInS: 600 } }]);
    const client = new IdentityClient({
      base: 'https://api.jp.mg',
      fetch: f,
      newKey: () => 'k',
      dataSaver: false,
    });

    await client.requestCode('hanta.r@gmail.com');

    expect(appels[0]?.headers).not.toHaveProperty('X-Data-Saver');
  });

  it('when dataSaver is omitted, the header is ABSENT (default is off)', async () => {
    // The other tests in this file don't pass `dataSaver` and would break
    // if the default were `true`. This test locks that default explicitly.
    const { f, appels } = fauxFetch([{ statut: 202, body: { ok: true, expiresInS: 600 } }]);
    const client = new IdentityClient({ base: 'https://api.jp.mg', fetch: f, newKey: () => 'k' });

    await client.requestCode('hanta.r@gmail.com');

    expect(appels[0]?.headers).not.toHaveProperty('X-Data-Saver');
  });

  it('the header applies to verifyCode too (it lives in the shared post())', async () => {
    // Proves the option is set at the client level, not per-method. If a
    // future refactor split post() into two, this test would break — which
    // is what we want, because splitting would need to preserve the parity.
    const { f, appels } = fauxFetch([{ statut: 200, body: SESSION_NOUVELLE }]);
    const client = new IdentityClient({
      base: 'https://api.jp.mg',
      fetch: f,
      newKey: () => 'k',
      dataSaver: true,
    });

    await client.verifyCode({ email: 'hanta.r@gmail.com', code: '482153' });

    expect(appels[0]?.headers['X-Data-Saver']).toBe('1');
  });
});
