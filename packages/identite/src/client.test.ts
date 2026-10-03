/**
 * F0.2 — le client authentifié et sa rotation
 *
 * Ce fichier couvre les deux propriétés que la spécification technique désigne
 * nommément comme testables côté client *(§12)* — « un seul rafraîchissement
 * en vol quand dix requêtes échouent ensemble » et « la clé d'idempotence
 * conservée au rejeu » — plus le tri des issues du §5, dont une implémentation
 * bâclée n'en traite jamais que deux.
 *
 * Tout passe par injection : faux `fetch`, fausse rotation. Aucun `vi.mock`.
 */
import { describe, expect, it } from 'vitest';

import { Offline } from './api.js';
import { ClientApi, SessionRevoquee, type JetonEnCours } from './client.js';

interface Reponse {
  readonly statut: number;
  readonly body?: unknown;
}

function fauxFetch(suite: readonly Reponse[] | ((n: number) => Reponse)) {
  const appels: { url: string; methode: string; headers: Record<string, string> }[] = [];
  let n = 0;
  const f = (async (url: string | URL, init?: RequestInit) => {
    const r =
      typeof suite === 'function' ? suite(n) : (suite[Math.min(n, suite.length - 1)] as Reponse);
    n += 1;
    appels.push({
      url: String(url),
      methode: String(init?.method),
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    return {
      ok: r.statut >= 200 && r.statut < 300,
      status: r.statut,
      json: async () => {
        if (r.body === undefined) throw new SyntaxE('corps vide');
        return r.body;
      },
    } as Response;
  }) as unknown as typeof fetch;
  return { f, appels };
}

/** Un 204 n'a pas de corps : `response.json()` y lève, comme dans un vrai navigateur. */
class SyntaxE extends Error {}

const JETON: JetonEnCours = { token: 'acces-2', expiresAt: 2_000_000 };
const NON_AUTH = { statut: 401, body: { code: 'NON_AUTHENTIFIE', message: 'Session expirée.' } };

describe('S8.3 — la clé d’idempotence, posée automatiquement', () => {
  // Ces six tests viennent de `apps/mobile/src/index.test.ts` : ils suivent la
  // classe, qui a quitté le noyau mobile pour être partagée avec le web.

  it('pose la clé sur une ÉCRITURE', async () => {
    // Un écran qui l'oublierait ouvrirait un trou dans RB10, et ça ne se
    // verrait qu'en production, sur un double prélèvement.
    const { f, appels } = fauxFetch([{ statut: 200, body: { ok: true } }]);
    const c = new ClientApi({ base: 'https://api.jp.mg', fetch: f });
    await c.ecrire('/commandes', { article: 'a1' });

    expect(appels[0]?.headers['Idempotency-Key']).toBeTruthy();
  });

  it('n’en pose PAS sur une lecture', async () => {
    const { f, appels } = fauxFetch([{ statut: 200, body: { ok: true } }]);
    const c = new ClientApi({ base: 'https://api.jp.mg', fetch: f });
    await c.lire('/articles');
    expect(appels[0]?.headers['Idempotency-Key']).toBeUndefined();
  });

  it('réutilise la clé fournie — c’est ce qui rend un rejeu sûr', async () => {
    const { f, appels } = fauxFetch([{ statut: 200, body: { ok: true } }]);
    const c = new ClientApi({ base: 'https://api.jp.mg', fetch: f });
    await c.ecrire('/commandes', { a: 1 }, 'cle-du-geste');
    await c.ecrire('/commandes', { a: 1 }, 'cle-du-geste');
    expect(appels.map((a) => a.headers['Idempotency-Key'])).toEqual([
      'cle-du-geste',
      'cle-du-geste', // le serveur reconnaîtra le rejeu
    ]);
  });

  it('distingue le HORS LIGNE d’une panne serveur', async () => {
    // `fetch` ne lève que sur un problème réseau ; une 500 est une réponse.
    const f = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const c = new ClientApi({ base: 'https://api.jp.mg', fetch: f });
    await expect(c.lire('/x')).rejects.toBeInstanceOf(Offline);
  });

  it('remonte l’enveloppe d’erreur SANS la retraduire', async () => {
    // Le message est déjà traduit par le serveur ; le refaire ici
    // dupliquerait les catalogues.
    const { f } = fauxFetch([
      { statut: 409, body: { code: 'STOCK_INSUFFISANT', message: 'Plus de stock.' } },
    ]);
    const c = new ClientApi({ base: 'https://api.jp.mg', fetch: f });
    await expect(c.ecrire('/x', {})).rejects.toMatchObject({ code: 'STOCK_INSUFFISANT' });
  });

  it('transmet la langue et le mode économie de données', async () => {
    const { f, appels } = fauxFetch([{ statut: 200, body: { ok: true } }]);
    const c = new ClientApi({
      base: 'https://api.jp.mg',
      fetch: f,
      langue: 'en',
      economieDonnees: true,
    });
    await c.lire('/x');
    expect(appels[0]?.headers['Accept-Language']).toBe('en');
    expect(appels[0]?.headers['X-Data-Saver']).toBe('1');
  });

  it('appelle `fetch` avec le bon `this` — sinon tout ressemble à une coupure', async () => {
    // Rangé dans un champ puis appelé en `this.f(…)`, le `fetch` d'un
    // navigateur reçoit l'instance comme `this` et lève « Illegal
    // invocation ». Comme c'est un `TypeError`, le client le prendrait pour
    // une panne réseau : « pas de connexion » affiché à quelqu'un de
    // parfaitement connecté, sur chaque requête.
    const vrai = globalThis.fetch;
    let appeleCorrectement = false;
    globalThis.fetch = function (this: unknown) {
      if (this !== globalThis) throw new TypeError('Illegal invocation');
      appeleCorrectement = true;
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) } as Response);
    } as unknown as typeof fetch;

    try {
      await new ClientApi({ base: 'https://api.jp.mg' }).lire('/x');
      expect(appeleCorrectement).toBe(true);
    } finally {
      globalThis.fetch = vrai;
    }
  });
});

describe('F0.2 — la requête authentifiée', () => {
  it('porte le jeton et le libellé d’appareil', async () => {
    const { f, appels } = fauxFetch([{ statut: 200, body: { sessions: [] } }]);
    const c = new ClientApi({
      base: 'https://api.jp.mg',
      fetch: f,
      libelleAppareil: 'Android 13',
      session: () => ({ token: 'acces-1', expiresAt: 1 }),
    });

    await c.lire('/identite/sessions');

    const h = appels[0]?.headers as Record<string, string>;
    expect(h['Authorization']).toBe('Bearer acces-1');
    expect(h['X-Device-Label']).toBe('Android 13');
  });

  it('accepte un 204 sans corps — couper un appareil n’en rend pas', async () => {
    // `response.json()` lève sur un corps vide. Sans le `catch`, chaque
    // coupure d'appareil ressemblerait à une panne.
    const { f } = fauxFetch([{ statut: 204 }]);
    const c = new ClientApi({ base: 'https://api.jp.mg', fetch: f });
    await expect(c.appeler('DELETE', '/identite/sessions/abc')).resolves.toBeNull();
  });
});

describe('F0.2 — la rotation sur 401', () => {
  it('rafraîchit, rejoue, et rend le résultat sans que l’écran sache rien', async () => {
    const { f, appels } = fauxFetch([NON_AUTH, { statut: 200, body: { sessions: ['ok'] } }]);
    let jeton = { token: 'acces-1', expiresAt: 1 };
    const c = new ClientApi({
      base: 'https://api.jp.mg',
      fetch: f,
      session: () => jeton,
      rafraichir: async () => {
        jeton = JETON;
        return JETON;
      },
    });

    await expect(c.lire('/identite/sessions')).resolves.toEqual({ sessions: ['ok'] });
    // Le rejeu part avec le NOUVEAU jeton : sans ça, il reprendrait le 401.
    expect(appels[1]?.headers['Authorization']).toBe('Bearer acces-2');
  });

  it('REJOUE AVEC LA MÊME CLÉ d’idempotence — décision D5', async () => {
    // Le défaut que ce test ferme : la clé fabriquée à l'intérieur de chaque
    // envoi. Le rejeu en produirait une neuve, et le serveur exécuterait
    // l'écriture DEUX FOIS. Sur une commande, c'est un double achat.
    let i = 0;
    const { f, appels } = fauxFetch([NON_AUTH, { statut: 200, body: { ok: true } }]);
    const c = new ClientApi({
      base: 'https://api.jp.mg',
      fetch: f,
      nouvelleCle: () => `cle-${(i += 1)}`,
      rafraichir: async () => JETON,
    });

    await c.ecrire('/commandes', { article: 'a1' });

    expect(appels).toHaveLength(2);
    expect(appels[0]?.headers['Idempotency-Key']).toBe('cle-1');
    expect(appels[1]?.headers['Idempotency-Key']).toBe('cle-1');
  });

  it('ne fait tourner le jeton QU’UNE FOIS pour dix requêtes tombées ensemble', async () => {
    // Dix rotations concurrentes partiraient toutes avec le même jeton de
    // rafraîchissement : neuf perdent la course, et seule la grâce de 60 s du
    // serveur éviterait une déconnexion que personne n'a demandée. On ne
    // s'appuie pas sur un filet côté serveur pour un défaut côté client.
    const { f } = fauxFetch((n) => (n < 10 ? NON_AUTH : { statut: 200, body: { ok: true } }));
    let rotations = 0;
    const c = new ClientApi({
      base: 'https://api.jp.mg',
      fetch: f,
      rafraichir: async () => {
        rotations += 1;
        return JETON;
      },
    });

    const dix = Array.from({ length: 10 }, (_, k) => c.lire(`/x/${k}`));
    await expect(Promise.all(dix)).resolves.toHaveLength(10);
    expect(rotations).toBe(1);
  });

  it('ne rejoue qu’une fois : un second 401 remonte tel quel', async () => {
    // Sans ce garde-fou, un serveur qui répond 401 en boucle ferait tourner
    // le client indéfiniment — sur un forfait de données compté au mégaoctet.
    const { f, appels } = fauxFetch([NON_AUTH]);
    const c = new ClientApi({ base: 'https://api.jp.mg', fetch: f, rafraichir: async () => JETON });

    await expect(c.lire('/x')).rejects.toMatchObject({ code: 'NON_AUTHENTIFIE' });
    expect(appels).toHaveLength(2);
  });

  it('ne rafraîchit PAS sur un mot de passe refusé', async () => {
    // `IDENTIFIANTS_INCORRECTS` est un 401 lui aussi, mais faire tourner le
    // jeton n'y changerait rien : on reposerait la même question après un
    // aller-retour de plus.
    const { f } = fauxFetch([
      {
        statut: 401,
        body: { code: 'IDENTIFIANTS_INCORRECTS', message: 'Mot de passe incorrect.' },
      },
    ]);
    let rotations = 0;
    const c = new ClientApi({
      base: 'https://api.jp.mg',
      fetch: f,
      rafraichir: async () => {
        rotations += 1;
        return JETON;
      },
    });

    await expect(c.ecrire('/identite/reverifier', { motDePasse: 'x' })).rejects.toMatchObject({
      code: 'IDENTIFIANTS_INCORRECTS',
    });
    expect(rotations).toBe(0);
  });

  it('déclare la session périmée quand il n’y a rien à faire tourner', async () => {
    // Le cas d'un client qui n'a jamais reçu de jeton long, ou dont le secret
    // a déjà été effacé. Rejouer serait sans espoir.
    const { f } = fauxFetch([NON_AUTH]);
    const c = new ClientApi({ base: 'https://api.jp.mg', fetch: f, rafraichir: async () => null });

    await expect(c.lire('/x')).rejects.toBeInstanceOf(SessionRevoquee);
    await expect(c.lire('/x')).rejects.toMatchObject({ motif: 'perimee' });
  });

  it('laisse passer le motif « réutilisation » sans le retoucher', async () => {
    // C'est le seul motif qui change le message affiché : « par sécurité,
    // cette session a été fermée ». L'écraser en « périmée » ferait passer un
    // vol détecté pour une expiration ordinaire.
    const { f } = fauxFetch([NON_AUTH]);
    const c = new ClientApi({
      base: 'https://api.jp.mg',
      fetch: f,
      rafraichir: async () => {
        throw new SessionRevoquee('reutilisation');
      },
    });

    await expect(c.lire('/x')).rejects.toMatchObject({ motif: 'reutilisation' });
  });

  it('une rotation ratée n’interdit pas la suivante', async () => {
    // La promesse partagée est retirée du champ APRÈS règlement. Gardée, un
    // échec réseau passager condamnerait la session pour la vie du process.
    const { f } = fauxFetch((n) => (n === 2 ? { statut: 200, body: { ok: true } } : NON_AUTH));
    let rotations = 0;
    const c = new ClientApi({
      base: 'https://api.jp.mg',
      fetch: f,
      rafraichir: async () => {
        rotations += 1;
        if (rotations === 1) throw new Offline('pas de connexion');
        return JETON;
      },
    });

    await expect(c.lire('/x')).rejects.toBeInstanceOf(Offline);
    await expect(c.lire('/x')).resolves.toEqual({ ok: true });
    expect(rotations).toBe(2);
  });
});
