/**
 * S8 — la coquille mobile
 *
 * Ce qui se vérifie sans téléphone : la file hors ligne qui rejoue dans l'ordre
 * avec la clé du GESTE, et la session à deux secrets — dont la règle qui fait
 * toute la valeur de F0.2, « un accès périmé ne ferme pas la session ».
 *
 * Le client API, lui, est testé dans `@jp/identite` : il y a déménagé avec sa
 * classe.
 */
import { describe, expect, it } from 'vitest';
import { Offline } from '@jp/identite';
import {
  analyserLien,
  CONSULTABLE_HORS_LIGNE,
  FileEcritures,
  LIENS_PROFONDS,
  MagasinMemoire,
  ONGLETS,
  resoudreUnivers,
  imposerUnivers,
  estPremiereVisite,
  marquerVu,
  ouvrirSession,
  etatSession,
  fermerSession,
  departDepuis,
  verifierTailleSecret,
  memoriserCompte,
  compteLocal,
} from './index.js';

describe('S8.4 — la file hors ligne', () => {
  it('fabrique la clé au moment du GESTE, pas de l’envoi', async () => {
    // Une clé fabriquée à l'envoi changerait à chaque tentative, et le
    // serveur verrait autant de requêtes différentes.
    const file = new FileEcritures(new MagasinMemoire());
    const e = await file.empiler({ methode: 'POST', chemin: '/commandes', corps: { a: 1 } });
    expect(e.cleIdempotence).toBeTruthy();
    const [gardee] = await file.enAttente();
    expect(gardee!.cleIdempotence).toBe(e.cleIdempotence);
  });

  it('rejoue DANS L’ORDRE', async () => {
    // Une confirmation de réception rejouée avant la commande qu'elle
    // confirme produirait un état incohérent.
    const file = new FileEcritures(new MagasinMemoire());
    for (const n of [1, 2, 3]) {
      await file.empiler({ methode: 'POST', chemin: `/e/${n}`, corps: { n } });
    }
    const vus: string[] = [];
    const r = await file.rejouer(async (e) => {
      vus.push(e.chemin);
    });
    expect(vus).toEqual(['/e/1', '/e/2', '/e/3']);
    expect(r).toEqual({ envoyees: 3, restantes: 0 });
  });

  it('S’ARRÊTE si le réseau est encore coupé, sans perdre la suite', async () => {
    const file = new FileEcritures(new MagasinMemoire());
    for (const n of [1, 2, 3]) {
      await file.empiler({ methode: 'POST', chemin: `/e/${n}`, corps: { n } });
    }
    let envoyees = 0;
    const r = await file.rejouer(async () => {
      if (envoyees >= 1) throw new Offline('pas de connexion');
      envoyees++;
    });
    expect(r.envoyees).toBe(1);
    expect(r.restantes).toBe(2); // les deux suivantes attendent leur tour
    expect((await file.enAttente()).map((e) => e.chemin)).toEqual(['/e/2', '/e/3']);
  });

  it('retire une écriture rejetée pour une raison MÉTIER', async () => {
    // Elle ne se réparera pas en réessayant, et bloquerait la file derrière.
    const file = new FileEcritures(new MagasinMemoire());
    await file.empiler({ methode: 'POST', chemin: '/refusee', corps: {} });
    await file.empiler({ methode: 'POST', chemin: '/ok', corps: {} });
    const vus: string[] = [];
    const r = await file.rejouer(async (e) => {
      if (e.chemin === '/refusee') throw { code: 'STOCK_INSUFFISANT' };
      vus.push(e.chemin);
    });
    expect(vus).toEqual(['/ok']);
    expect(r.restantes).toBe(0);
  });

  it('le code de retrait fait partie de ce qui reste consultable', () => {
    // Une acheteuse au point relais sans réseau et sans son code repart
    // sans son colis — et elle a payé (F13.5).
    expect(CONSULTABLE_HORS_LIGNE).toContain('le code de retrait');
  });
});

describe('S8.1 — navigation et liens profonds', () => {
  it('reconnaît chaque lien et en extrait le paramètre', () => {
    expect(analyserLien('jp://vendeur/miora')).toEqual({ cible: 'vitrine', parametre: 'miora' });
    expect(analyserLien('jp://article/abc-123')).toEqual({
      cible: 'article',
      parametre: 'abc-123',
    });
    expect(analyserLien('jp://cadeau/xyz')).toEqual({ cible: 'cadeau', parametre: 'xyz' });
  });

  it('ignore les paramètres de suivi collés au lien', () => {
    expect(analyserLien('jp://vendeur/miora?utm=whatsapp')).toEqual({
      cible: 'vitrine',
      parametre: 'miora',
    });
  });

  it('rend null sur un lien inconnu ou vide', () => {
    expect(analyserLien('jp://inconnu/x')).toBeNull();
    expect(analyserLien('jp://vendeur/')).toBeNull();
    expect(analyserLien('https://jp.mg')).toBeNull();
  });

  it('déclare les cinq onglets et les cinq liens', () => {
    expect(ONGLETS).toHaveLength(5);
    expect(Object.keys(LIENS_PROFONDS)).toHaveLength(5);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// S8.2 et S8.4 — le stockage sur l'appareil
//
// `expo-secure-store` et `AsyncStorage` n'existent pas hors d'un appareil : on
// les remplace par des magasins en mémoire qui respectent le même contrat, y
// compris la limite de 2 048 octets du trousseau.
// ═══════════════════════════════════════════════════════════════════════════

function magasinFactice() {
  const contenu = new Map<string, string>();
  return {
    contenu,
    lire: async (c: string) => contenu.get(c) ?? null,
    ecrire: async (c: string, v: string) => void contenu.set(c, v),
    effacer: async (c: string) => void contenu.delete(c),
  };
}

describe('S8.4 — l’univers courant sur l’appareil', () => {
  const deux = [
    { cle: 'mode', onglet: 'Mode' },
    { cle: 'beaute', onglet: 'Beauté' },
  ];

  it('sans rien de mémorisé, prend le premier ouvert', async () => {
    const m = magasinFactice();
    const r = await resoudreUnivers(deux, m);
    expect(r).toEqual({ cle: 'mode', change: false });
    expect(await m.lire('jp.univers.courant')).toBe('mode');
  });

  it('respecte l’univers mémorisé', async () => {
    const m = magasinFactice();
    await m.ecrire('jp.univers.courant', 'beaute');
    expect(await resoudreUnivers(deux, m)).toEqual({ cle: 'beaute', change: false });
  });

  it('BASCULE ET LE SIGNALE si l’univers mémorisé a été fermé', async () => {
    // Basculer en silence serait déroutant : la personne ouvrirait l'app sur
    // un autre univers sans comprendre pourquoi.
    const m = magasinFactice();
    await m.ecrire('jp.univers.courant', 'tech'); // fermé entre-temps
    const r = await resoudreUnivers(deux, m);
    expect(r).toEqual({ cle: 'mode', change: true, ancien: 'tech' });
  });

  it('refuse de démarrer sans aucun univers ouvert', async () => {
    // C'est une erreur de déploiement, pas un cas d'usage.
    await expect(resoudreUnivers([], magasinFactice())).rejects.toThrow();
  });

  it('un lien profond impose son univers et dit s’il a changé', async () => {
    const m = magasinFactice();
    await m.ecrire('jp.univers.courant', 'mode');
    expect(await imposerUnivers('beaute', m)).toBe(true); // l'écran doit recharger
    expect(await imposerUnivers('beaute', m)).toBe(false); // déjà dessus
  });

  it('la signature ne s’affiche qu’à la première visite', async () => {
    const m = magasinFactice();
    expect(await estPremiereVisite('beaute', m)).toBe(true);
    await marquerVu('beaute', m);
    expect(await estPremiereVisite('beaute', m)).toBe(false);
    expect(await estPremiereVisite('mode', m)).toBe(true); // l'autre reste neuf
  });
});

describe('S8.2 — la session dans le trousseau', () => {
  const DANS_1H = () => Date.now() + 3_600_000;

  it('distingue « aucune », « périmée » et « ouverte »', async () => {
    // Trois situations différentes, qui ne se racontent pas pareil.
    const m = magasinFactice();
    expect(await etatSession(m)).toEqual({ quoi: 'aucune' });

    await ouvrirSession({ token: 'jeton-abc', expiresAt: Date.now() - 1000 }, m);
    expect(await etatSession(m)).toEqual({ quoi: 'perimee' });

    const dans1h = DANS_1H();
    await ouvrirSession({ token: 'jeton-abc', expiresAt: dans1h }, m);
    expect(await etatSession(m)).toMatchObject({
      quoi: 'ouverte',
      token: 'jeton-abc',
      expiresAt: dans1h,
    });
  });

  it('traite une échéance illisible comme périmée', async () => {
    // On redemande un code plutôt que de partir avec un jeton dont on ne sait
    // rien.
    const m = magasinFactice();
    await m.ecrire('jp.session.token', 'abc');
    await m.ecrire('jp.session.expire', 'pas-un-nombre');
    expect(await etatSession(m)).toEqual({ quoi: 'perimee' });
  });

  it('fermer efface les secrets SANS dépendre du réseau', async () => {
    // Quelqu'un qui se déconnecte dans un cybercafé ne doit pas dépendre du
    // réseau pour que ses secrets disparaissent de l'appareil.
    const m = magasinFactice();
    await ouvrirSession(
      {
        token: 'abc',
        expiresAt: DANS_1H(),
        refreshToken: 'v1.1.secret',
        refreshExpiresAt: DANS_1H(),
        sessionId: 'sess-1',
      },
      m,
    );
    await fermerSession(m);
    expect([...m.contenu.keys()].filter((c) => c.startsWith('jp.session'))).toEqual([]);
    expect(await etatSession(m)).toEqual({ quoi: 'aucune' });
  });

  it('refuse d’écrire un CACHE dans le trousseau', async () => {
    // Le trousseau est limité à 2 048 octets. La contrainte impose le bon
    // usage : ce qui ne tient pas dedans n'est pas un secret.
    expect(() => verifierTailleSecret('x'.repeat(3000))).toThrow(/trousseau/i);
    expect(() => verifierTailleSecret('jeton-court')).not.toThrow();
  });
});

describe('F0.2 — les deux secrets, et lequel fait vivre la session', () => {
  const DANS_1H = () => Date.now() + 3_600_000;

  it('range le couple et le relit entier', async () => {
    const m = magasinFactice();
    const echeance = DANS_1H();
    await ouvrirSession(
      {
        token: 'acces-1',
        expiresAt: echeance,
        refreshToken: 'v1.3.secret',
        refreshExpiresAt: echeance,
        sessionId: 'sess-7',
      },
      m,
    );

    expect(await etatSession(m)).toEqual({
      quoi: 'ouverte',
      token: 'acces-1',
      expiresAt: echeance,
      refreshToken: 'v1.3.secret',
      refreshExpiresAt: echeance,
      sessionId: 'sess-7',
    });
  });

  it('UN ACCÈS PÉRIMÉ NE FERME PAS la session tant que le jeton long vit', async () => {
    // C'est la promesse même de F0.2 : on ouvre l'application et on est déjà
    // connectée. Traiter l'accès expiré comme une fin de session renverrait à
    // l'écran de connexion toutes les quinze minutes — exactement ce que la
    // rotation existe pour éviter.
    const m = magasinFactice();
    await ouvrirSession(
      {
        token: 'acces-mort',
        expiresAt: Date.now() - 1000,
        refreshToken: 'v1.3.secret',
        refreshExpiresAt: DANS_1H(),
      },
      m,
    );

    expect(await etatSession(m)).toMatchObject({ quoi: 'ouverte', refreshToken: 'v1.3.secret' });
  });

  it('les deux morts, alors seulement, la session est périmée', async () => {
    const m = magasinFactice();
    await ouvrirSession(
      {
        token: 'acces-mort',
        expiresAt: Date.now() - 1000,
        refreshToken: 'v1.3.secret',
        refreshExpiresAt: Date.now() - 1000,
      },
      m,
    );

    expect(await etatSession(m)).toEqual({ quoi: 'perimee' });
  });

  it('un serveur qui n’émet plus de jeton long efface l’ancien', async () => {
    // Sinon le trousseau garderait un secret orphelin à côté d'un jeton
    // d'accès neuf, et la rotation suivante partirait avec un jeton d'une
    // session que le serveur ne connaît plus.
    const m = magasinFactice();
    await ouvrirSession(
      {
        token: 'a',
        expiresAt: DANS_1H(),
        refreshToken: 'v1.1.secret',
        refreshExpiresAt: DANS_1H(),
      },
      m,
    );
    await ouvrirSession({ token: 'b', expiresAt: DANS_1H() }, m);

    expect(await m.lire('jp.session.rafraichissement')).toBeNull();
  });

  it('mémorise le compte HORS du trousseau — ni l’adresse ni le mot de passe n’y sont des secrets', async () => {
    // Ce couple permet à l'écran de preuve de choisir entre le champ de mot de
    // passe et le code, et de savoir OÙ envoyer ce code — sans aller-retour,
    // alors que la réponse de rotation ne porte pas le profil.
    const m = magasinFactice();
    expect(await compteLocal(m)).toBeNull();

    await memoriserCompte({ email: 'hanta@exemple.mg', aUnMotDePasse: true }, m);
    expect(await compteLocal(m)).toEqual({ email: 'hanta@exemple.mg', aUnMotDePasse: true });
    // Dans le magasin ORDINAIRE, pas dans le trousseau.
    expect(m.contenu.has('jp.compte.email')).toBe(true);
  });

  it('le doute sur le mot de passe répond « non » — c’est le côté qui laisse une issue', async () => {
    const m = magasinFactice();
    await m.ecrire('jp.compte.email', 'hanta@exemple.mg');
    expect(await compteLocal(m)).toEqual({ email: 'hanta@exemple.mg', aUnMotDePasse: false });
  });
});

describe('S8.2 — où part-on au démarrage, et que faut-il effacer', () => {
  it('une session ouverte mène à l’accueil, avec ses deux secrets', () => {
    const d = departDepuis({
      quoi: 'ouverte',
      token: 'jeton-abc',
      expiresAt: 1_800_000_000_000,
      refreshToken: 'v1.2.secret',
      refreshExpiresAt: 1_800_777_000_000,
      sessionId: 'sess-1',
    });
    expect(d).toEqual({
      quoi: 'accueil',
      session: {
        token: 'jeton-abc',
        expiresAt: 1_800_000_000_000,
        refreshToken: 'v1.2.secret',
        refreshExpiresAt: 1_800_777_000_000,
        sessionId: 'sess-1',
      },
    });
  });

  it('une session PÉRIMÉE se distingue d’une session absente', () => {
    // Le distinguo porte deux conséquences : effacer les secrets morts, et le
    // dire à l'écran. Des secrets périmés restent sinon dans le trousseau pour
    // la vie de l'appareil, revente d'occasion comprise.
    expect(departDepuis({ quoi: 'perimee' })).toEqual({ quoi: 'login', motif: 'perimee' });
  });

  it('aucune session ne demande ni ménage ni explication', () => {
    expect(departDepuis({ quoi: 'aucune' })).toEqual({ quoi: 'login', motif: 'aucune' });
  });

  it('le ménage fait, la fois suivante n’a plus rien à effacer', async () => {
    // Le bout à bout : périmée → on efface → « aucune » la fois suivante.
    const m = magasinFactice();
    await ouvrirSession({ token: 'jeton-mort', expiresAt: Date.now() - 1000 }, m);
    expect(departDepuis(await etatSession(m))).toEqual({ quoi: 'login', motif: 'perimee' });

    await fermerSession(m);
    expect(departDepuis(await etatSession(m))).toEqual({ quoi: 'login', motif: 'aucune' });
  });
});
