/**
 * config.test.ts — F0.2
 *
 * Ce qui est éprouvé ici n'est pas « la fonction lit une variable », c'est
 * qu'elle REFUSE ce qui provoquerait une panne muette. Une origine avec une
 * barre oblique finale ne produit aucune erreur à l'exécution : le navigateur
 * refuse la réponse, le serveur n'en journalise rien, et le web paraît
 * simplement cassé.
 */
import { describe, expect, it } from 'vitest';
import {
  configPaiement,
  originesAutorisees,
  dureeJetonAccesMs,
  CLE_ORIGINES,
  CLE_DUREE_JETON_ACCES,
  configVerification,
  CLES_VERIFICATION as V,
} from '../src/plateforme/config.js';
import { METHODES_SERVIES } from '../src/plateforme/serveur.js';
import { routes as routesIdentite } from '../src/modules/identite/routes.js';
import { auth } from '@jp/contracts';

describe('originesAutorisees', () => {
  it('découpe, taille les espaces et dédoublonne', () => {
    const origines = originesAutorisees({
      [CLE_ORIGINES]: 'https://jp.mg , http://localhost:5173,https://jp.mg,',
    });
    expect(origines).toEqual(['https://jp.mg', 'http://localhost:5173']);
  });

  it('accepte la liste VIDE — c’est un choix, pas une panne', () => {
    // Elle dit « aucun navigateur ne lit de réponse », ce qui est la posture
    // juste pour un service que seul le mobile appelle.
    expect(originesAutorisees({ [CLE_ORIGINES]: '' })).toEqual([]);
  });

  it('refuse l’ABSENCE de la variable', () => {
    // Un oubli et un choix délibéré ne doivent pas se ressembler.
    expect(() => originesAutorisees({})).toThrow(CLE_ORIGINES);
  });

  it('refuse une barre oblique finale, un chemin, une origine sans schéma', () => {
    for (const mauvaise of ['https://jp.mg/', 'https://jp.mg/app', 'jp.mg', 'ftp://jp.mg']) {
      expect(() => originesAutorisees({ [CLE_ORIGINES]: mauvaise })).toThrow(mauvaise);
    }
  });

  it('nomme l’origine fautive dans le message', () => {
    // Le message sera cité dans la documentation d'exploitation : il doit
    // dire QUELLE entrée est en cause, pas seulement qu'il y en a une.
    expect(() =>
      originesAutorisees({ [CLE_ORIGINES]: 'https://bon.mg,https://mauvais.mg/' }),
    ).toThrow('https://mauvais.mg/');
  });
});

describe('dureeJetonAccesMs', () => {
  it('vaut 15 minutes par défaut', () => {
    expect(dureeJetonAccesMs({})).toBe(auth.ACCESS_TTL_MS);
    expect(dureeJetonAccesMs({ [CLE_DUREE_JETON_ACCES]: '  ' })).toBe(auth.ACCESS_TTL_MS);
  });

  it('accepte la valeur de transition à 90 jours', () => {
    const quatreVingtDix = 90 * 24 * 60 * 60 * 1000;
    expect(dureeJetonAccesMs({ [CLE_DUREE_JETON_ACCES]: String(quatreVingtDix) })).toBe(
      quatreVingtDix,
    );
  });

  it('refuse « 900 » — la faute de frappe qui arrivera', () => {
    // Écrire 900 en pensant secondes là où la variable est en millisecondes.
    // Sans le plancher, chaque requête déclencherait une rotation.
    expect(() => dureeJetonAccesMs({ [CLE_DUREE_JETON_ACCES]: '900' })).toThrow('MILLISECONDES');
  });

  it('refuse ce qui dépasse le plafond absolu d’une session', () => {
    expect(() =>
      dureeJetonAccesMs({ [CLE_DUREE_JETON_ACCES]: String(auth.REFRESH_ABSOLUTE_TTL_MS + 1) }),
    ).toThrow(CLE_DUREE_JETON_ACCES);
  });

  it('refuse ce qui n’est pas un entier — là où parseInt aurait accepté', () => {
    // C'est la raison d'être de `Number` plutôt que `parseInt` :
    // `parseInt('900000abc')` rend 900000 sans se plaindre.
    for (const mauvais of ['900000abc', '900000.5', 'quinze minutes']) {
      expect(() => dureeJetonAccesMs({ [CLE_DUREE_JETON_ACCES]: mauvais })).toThrow();
    }
  });

  it('accepte la notation scientifique — `Number` la comprend, et c’est sans danger', () => {
    // `9e5` vaut exactement 900000. Le refuser serait du zèle : la valeur est
    // un entier de la bonne plage, seule son écriture est inhabituelle.
    expect(dureeJetonAccesMs({ [CLE_DUREE_JETON_ACCES]: '9e5' })).toBe(900_000);
  });
});

describe('configVerification — F0.6', () => {
  const complete = {
    [V.cleApi]: 'cle',
    [V.fluxId]: 'flux',
    [V.secretWebhook]: 'secret-webhook',
    [V.poivreEmpreinte]: 'p'.repeat(32),
    [V.urlRetour]: 'https://jp.mg/verification/retour',
  };

  it('rend null quand AUCUNE variable n’est posée : un poste sans Didit démarre', () => {
    expect(configVerification({})).toBeNull();
  });

  it('lève quand elles sont posées à moitié, en nommant celles qui manquent', () => {
    // Une clé d'API sans secret de webhook : des dossiers déposés dont aucun
    // verdict ne pourra jamais être reçu.
    expect(() => configVerification({ [V.cleApi]: 'cle' })).toThrow(V.secretWebhook);
  });

  it('refuse un poivre de moins de 32 caractères', () => {
    expect(() => configVerification({ ...complete, [V.poivreEmpreinte]: 'court' })).toThrow(
      V.poivreEmpreinte,
    );
  });

  it('défaut sandbox, et refuse un environnement inconnu', () => {
    expect(configVerification(complete)?.environnement).toBe('sandbox');
    expect(configVerification({ ...complete, [V.environnement]: 'live' })?.environnement).toBe(
      'live',
    );
    expect(() => configVerification({ ...complete, [V.environnement]: 'prod' })).toThrow();
  });

  it('garde les deux secrets distincts', () => {
    const c = configVerification(complete)!;
    expect(c.cleApi).toBe('cle');
    expect(c.secretWebhook).toBe('secret-webhook');
    expect(c.urlBase).toBe('https://verification.didit.me');
  });
});

/**
 * Le préflight CORS et la réalité des routes — F0.2
 *
 * **Le défaut que ce test ferme a coûté une demi-journée de recette.**
 * `@fastify/cors` n'autorise que `GET,HEAD,POST` par défaut : le navigateur se
 * voyait donc refuser `PATCH /identite/profil` et les deux
 * `DELETE /identite/sessions…`, que l'API sert pourtant. Et le symptôme ne
 * ressemble à rien — `fetch` rejette avec un `TypeError`, comme un câble
 * débranché, si bien que le client annonce « pas de connexion » à quelqu'un de
 * parfaitement connecté.
 *
 * On ne compare donc pas la liste à une autre liste écrite à la main : on la
 * compare à l'INVENTAIRE que le module déclare. Une route ajoutée avec une
 * méthode nouvelle casse ici, et non dans un navigateur six semaines plus tard.
 */
describe('configPaiement — F4.1', () => {
  const NOTIF = 'https://abcd-1234.ngrok-free.app/';

  it('sans PAPI_CLE : null (le paiement répond 503, l’API démarre)', () => {
    expect(configPaiement({})).toBeNull();
    expect(configPaiement({ PAPI_CLE: '  ' })).toBeNull();
  });

  it('clé et adresse publique : lue, sans barre finale, retour vers le web', () => {
    expect(
      configPaiement({ PAPI_CLE: 'k', PAPI_URL_NOTIFICATION: NOTIF, JP_URL_WEB: 'https://jp.mg' }),
    ).toEqual({
      cle: 'k',
      urlBase: 'https://app.papi.mg',
      urlNotification: 'https://abcd-1234.ngrok-free.app',
      urlRetour: 'https://jp.mg/paiement/retour',
      modeTest: false,
    });
  });

  it('clé sans adresse de notification publique HTTPS : refus de démarrer', () => {
    expect(() => configPaiement({ PAPI_CLE: 'k' })).toThrow('PAPI_URL_NOTIFICATION');
    expect(() =>
      configPaiement({ PAPI_CLE: 'k', PAPI_URL_NOTIFICATION: 'http://abcd.ngrok-free.app' }),
    ).toThrow('HTTPS');
    expect(() =>
      configPaiement({ PAPI_CLE: 'k', PAPI_URL_NOTIFICATION: 'https://localhost:3000' }),
    ).toThrow('joindre');
  });
});

describe('CORS — les méthodes servies sont toutes autorisées', () => {
  it('couvre chaque méthode déclarée par le module identite', () => {
    const declarees = [...new Set(routesIdentite.map((r) => r.methode))];
    expect(declarees.length).toBeGreaterThan(0);
    for (const methode of declarees) {
      expect(METHODES_SERVIES, `${methode} est servie mais absente de la liste CORS`).toContain(
        methode,
      );
    }
  });

  it('autorise nommément PATCH et DELETE — les deux que le défaut coupait', () => {
    expect(METHODES_SERVIES).toContain('PATCH');
    expect(METHODES_SERVIES).toContain('DELETE');
  });
});
