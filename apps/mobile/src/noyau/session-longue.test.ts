/**
 * F0.2 — la rotation vue de l'appareil, et le rejeu de la file
 *
 * Deux mécanismes que rien ne couvrait, pour deux raisons différentes : la
 * rotation n'existait pas, et la jonction entre la file hors ligne et le
 * client API non plus *(spéc technique §12)*.
 *
 * Tout est injecté — faux client, magasin en mémoire, abonnement réseau
 * manuel. Aucun composant n'est rendu, aucun module n'est simulé : c'est la
 * règle de S8, et c'est ce qui permet de faire tourner ces tests sans
 * téléphone.
 */
import { describe, expect, it } from 'vitest';
import { Offline, SessionRevoquee, type NetworkSubscription } from '@jp/identite';

import { FileEcritures, MagasinMemoire } from './hors-ligne.js';
import { creerRafraichissement } from './rafraichissement.js';
import { etatSession, ouvrirSession } from './session.js';
import { brancherSynchronisation } from './synchronisation.js';

function magasinFactice() {
  const contenu = new Map<string, string>();
  return {
    contenu,
    lire: async (c: string) => contenu.get(c) ?? null,
    ecrire: async (c: string, v: string) => void contenu.set(c, v),
    effacer: async (c: string) => void contenu.delete(c),
  };
}

const DANS_1H = () => Date.now() + 3_600_000;

/** Un magasin déjà porteur d'une session complète — le cas courant. */
async function avecSession() {
  const m = magasinFactice();
  await ouvrirSession(
    {
      token: 'acces-1',
      expiresAt: Date.now() - 1000, // l'accès vient d'expirer : le motif de l'appel
      refreshToken: `v1.3.${'a'.repeat(43)}`,
      refreshExpiresAt: DANS_1H(),
      sessionId: 'sess-1',
    },
    m,
  );
  return m;
}

const REPONSE_ROTATION = {
  token: 'acces-2',
  expiresAt: 1_800_000_900_000,
  jetonRafraichissement: `v1.4.${'b'.repeat(43)}`,
  rafraichissementExpireLe: 1_800_777_000_000,
  sessionId: 'sess-1',
};

describe('F0.2 — la rotation côté appareil', () => {
  it('range le couple suivant et rend le jeton neuf', async () => {
    const m = await avecSession();
    let annonce: { token: string } | null = null;
    const rafraichir = creerRafraichissement({
      client: { refresh: async () => REPONSE_ROTATION },
      magasin: m,
      surRotation: (j) => {
        annonce = j;
      },
    });

    const jeton = await rafraichir();

    expect(jeton).toEqual({ token: 'acces-2', expiresAt: 1_800_000_900_000 });
    // Le jeton en MÉMOIRE doit suivre : sans ce rappel, le trousseau serait à
    // jour et chaque requête continuerait de présenter l'ancien jeton.
    expect(annonce).toEqual({ token: 'acces-2', expiresAt: 1_800_000_900_000 });
    // La génération a tourné : c'est le nouveau secret qui est rangé.
    expect(await m.lire('jp.session.rafraichissement')).toBe(
      REPONSE_ROTATION.jetonRafraichissement,
    );
  });

  it('rend `null` quand il n’y a RIEN à faire tourner', async () => {
    // Une session ouverte par un serveur qui n'émet pas encore de couple.
    // Rejouer serait sans espoir ; le client en déduit une session périmée.
    const m = magasinFactice();
    await ouvrirSession({ token: 'acces-1', expiresAt: DANS_1H() }, m);
    const rafraichir = creerRafraichissement({
      client: {
        refresh: async () => {
          throw new Error('ne devrait pas être appelé');
        },
      },
      magasin: m,
    });

    await expect(rafraichir()).resolves.toBeNull();
  });

  it('EFFACE les secrets sur un rejeu détecté, et dit pourquoi', async () => {
    const m = await avecSession();
    const rafraichir = creerRafraichissement({
      client: {
        refresh: async () => {
          throw { code: 'REJEU_DETECTE', message: 'Par sécurité, cette session a été fermée.' };
        },
      },
      magasin: m,
    });

    await expect(rafraichir()).rejects.toMatchObject({ motif: 'reutilisation' });
    expect(await etatSession(m)).toEqual({ quoi: 'aucune' });
  });

  it('efface aussi sur un secret refusé, mais sans expliquer', async () => {
    // Expiration, plafond des 180 jours, coupure depuis un autre appareil :
    // les distinguer renseignerait un attaquant et n'apprendrait rien à qui
    // vient de se faire couper volontairement.
    const m = await avecSession();
    const rafraichir = creerRafraichissement({
      client: {
        refresh: async () => {
          throw { code: 'NON_AUTHENTIFIE', message: 'Session expirée.' };
        },
      },
      magasin: m,
    });

    await expect(rafraichir()).rejects.toMatchObject({ motif: 'perimee' });
    expect(await etatSession(m)).toEqual({ quoi: 'aucune' });
  });

  it('NE TOUCHE À RIEN quand le réseau est coupé', async () => {
    // Une panne qui déconnecterait l'utilisatrice serait une panne aggravée
    // *(spéc fonctionnelle §5.10)*. Les secrets restent, la session repartira.
    const m = await avecSession();
    const rafraichir = creerRafraichissement({
      client: {
        refresh: async () => {
          throw new Offline('pas de connexion');
        },
      },
      magasin: m,
    });

    await expect(rafraichir()).rejects.toBeInstanceOf(Offline);
    expect(await m.lire('jp.session.rafraichissement')).toBeTruthy();
  });

  it('ne tue pas la session sur un débit dépassé', async () => {
    // 429 ne dit rien sur la validité du secret : la session est peut-être
    // parfaitement valide, et la jeter serait une déconnexion gratuite.
    const m = await avecSession();
    const rafraichir = creerRafraichissement({
      client: {
        refresh: async () => {
          throw { code: 'DEBIT_DEPASSE', message: 'Trop de demandes.' };
        },
      },
      magasin: m,
    });

    await expect(rafraichir()).rejects.toMatchObject({ code: 'DEBIT_DEPASSE' });
    await expect(rafraichir()).rejects.not.toBeInstanceOf(SessionRevoquee);
    expect(await m.lire('jp.session.rafraichissement')).toBeTruthy();
  });
});

describe('F0.2 — la file hors ligne branchée sur le client', () => {
  /** Un abonnement réseau qu'on déclenche à la main. */
  function reseauManuel() {
    let onOnline = () => {};
    const abonner: NetworkSubscription = (e) => {
      onOnline = e.onOnline;
      return () => {
        onOnline = () => {};
      };
    };
    return { abonner, revientEnLigne: () => onOnline() };
  }

  it('rejoue les écritures AVEC LEUR CLÉ D’ORIGINE au retour du réseau', async () => {
    // Le point de toute la jonction : une clé neuve ferait exécuter
    // l'écriture deux fois côté serveur — sur une commande, un double achat.
    const file = new FileEcritures(new MagasinMemoire());
    const e = await file.empiler({ methode: 'POST', chemin: '/commandes', corps: { a: 1 } });

    const envois: { chemin: string; cle: unknown }[] = [];
    const reseau = reseauManuel();
    brancherSynchronisation({
      client: {
        appeler: async (_m: string, chemin: string, _c?: unknown, cle?: string) => {
          envois.push({ chemin, cle });
          return null as never;
        },
      },
      file,
      ecouterReseau: reseau.abonner,
    });

    reseau.revientEnLigne();
    await new Promise((r) => setTimeout(r, 0));

    expect(envois).toEqual([{ chemin: '/commandes', cle: e.cleIdempotence }]);
    expect(await file.enAttente()).toEqual([]);
  });

  it('ne rejoue pas deux fois quand le réseau vacille', async () => {
    // NetInfo annonce plusieurs retours en quelques secondes au passage de la
    // donnée mobile au wifi. Le serveur reconnaîtrait les doublons par leur
    // clé, mais sur un forfait compté au mégaoctet, l'envoi se paie quand même.
    const file = new FileEcritures(new MagasinMemoire());
    await file.empiler({ methode: 'POST', chemin: '/e/1', corps: {} });

    let envois = 0;
    let debloquer = () => {};
    const attente = new Promise<void>((r) => {
      debloquer = r;
    });
    const reseau = reseauManuel();
    brancherSynchronisation({
      client: {
        appeler: async () => {
          envois += 1;
          await attente;
          return null as never;
        },
      },
      file,
      ecouterReseau: reseau.abonner,
    });

    reseau.revientEnLigne();
    reseau.revientEnLigne(); // le second ne doit rien déclencher
    await new Promise((r) => setTimeout(r, 0));
    debloquer();
    await new Promise((r) => setTimeout(r, 0));

    expect(envois).toBe(1);
  });

  it('se débranche proprement', async () => {
    const file = new FileEcritures(new MagasinMemoire());
    await file.empiler({ methode: 'POST', chemin: '/e/1', corps: {} });
    let envois = 0;
    const reseau = reseauManuel();
    const debrancher = brancherSynchronisation({
      client: {
        appeler: async () => {
          envois += 1;
          return null as never;
        },
      },
      file,
      ecouterReseau: reseau.abonner,
    });

    debrancher();
    reseau.revientEnLigne();
    await new Promise((r) => setTimeout(r, 0));

    expect(envois).toBe(0);
  });
});
