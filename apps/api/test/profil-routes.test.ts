/**
 * F0.5 — `GET` et `PUT /moi/profil`, sur l'application et la base réelles
 *
 * Ce que ces tests éprouvent : l'authentification, le remplacement complet
 * (un champ vidé est vidé), le 400 qui nomme le champ fautif, l'idempotence
 * par nature, le profil vide d'un compte qui n'a jamais rien enregistré, et le
 * refus d'écrire sur un compte supprimé.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { profile } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { enregistrerRoutes } from '../src/modules/identite/routes.js';
import { profilAcheteur } from '../src/modules/identite/profil.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { creerUtilisateur, enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (fastify, db) => {
      enregistrerRoutes(fastify, db);
    },
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

async function unCompteConnecte() {
  const utilisateur = await creerUtilisateur(base.prisma, unEmailNeuf('profil'));
  const session = await ouvrirUneSession(base.prisma, utilisateur.id);
  return { utilisateur, entetes: enTeteBearer(session.jetonAcces) };
}

const complet: profile.BuyerProfile = {
  tailleHaut: 'M',
  tailleBas: 'L',
  pointure: 38,
  morphologie: 'pear',
  budget: { min: 20_000, max: 50_000 },
  styles: ['wax', 'traditionnel'],
  couleurs: ['rouge', 'noir'],
  mesures: { poitrine: 92, taille: 74, hanches: 100 },
  categories: ['robe'],
};

const lire = (entetes: Record<string, string>) =>
  app.inject({ method: 'GET', url: profile.PATHS.profil, headers: entetes });

const remplacer = (entetes: Record<string, string>, corps: unknown) =>
  app.inject({
    method: 'PUT',
    url: profile.PATHS.profil,
    headers: entetes,
    payload: corps as object,
  });

describe('F0.5 — authentification', () => {
  it.each(['GET', 'PUT'] as const)('%s sans jeton : 401', async (method) => {
    const r = await app.inject({
      method,
      url: profile.PATHS.profil,
      ...(method === 'PUT' ? { payload: complet } : {}),
    });
    expect(r.statusCode).toBe(401);
  });
});

describe('GET /moi/profil', () => {
  it('un compte qui n’a rien enregistré lit un profil vide — pas une erreur', async () => {
    const { entetes } = await unCompteConnecte();
    const r = await lire(entetes);
    expect(r.statusCode).toBe(200);
    const corps = profile.BuyerProfileResponseSchema.parse(r.json());
    expect(corps.profil).toEqual(profile.EMPTY_PROFILE);
  });

  it('porte le prénom et la photo du compte, en lecture seule', async () => {
    const { utilisateur, entetes } = await unCompteConnecte();
    await base.proprietaire.query(
      `UPDATE app_user SET first_name = 'Rasoa', photo_url = 'https://cdn.jp.mg/r.jpg' WHERE id = $1`,
      [utilisateur.id],
    );
    const corps = profile.BuyerProfileResponseSchema.parse((await lire(entetes)).json());
    expect(corps).toMatchObject({ prenom: 'Rasoa', photoUrl: 'https://cdn.jp.mg/r.jpg' });
  });
});

describe('PUT /moi/profil — remplacer', () => {
  it('200 : la réponse et la relecture rendent exactement ce qui a été envoyé', async () => {
    const { entetes } = await unCompteConnecte();
    const r = await remplacer(entetes, complet);
    expect(r.statusCode).toBe(200);
    expect(profile.BuyerProfileResponseSchema.parse(r.json()).profil).toEqual(complet);
    expect(profile.BuyerProfileResponseSchema.parse((await lire(entetes)).json()).profil).toEqual(
      complet,
    );
  });

  it('remplacement complet : un champ vidé est vidé en base, pas « laissé tel quel »', async () => {
    const { utilisateur, entetes } = await unCompteConnecte();
    await remplacer(entetes, complet);
    const vide = {
      ...complet,
      budget: null,
      couleurs: [],
      mesures: { ...complet.mesures, taille: null },
    };
    expect((await remplacer(entetes, vide)).statusCode).toBe(200);
    const { rows } = await base.proprietaire.query(
      `SELECT budget_min, budget_max, colors, waist_cm, chest_cm FROM buyer_profile WHERE user_id = $1`,
      [utilisateur.id],
    );
    expect(rows[0]).toEqual({
      budget_min: null,
      budget_max: null,
      colors: [],
      waist_cm: null,
      chest_cm: 92,
    });
  });

  it('idempotent par nature : deux fois le même formulaire, une ligne, même contenu', async () => {
    const { utilisateur, entetes } = await unCompteConnecte();
    const a = await remplacer(entetes, complet);
    const b = await remplacer(entetes, complet);
    expect(b.json()).toEqual(a.json());
    const { rows } = await base.proprietaire.query(
      `SELECT count(*)::int AS n FROM buyer_profile WHERE user_id = $1`,
      [utilisateur.id],
    );
    expect(rows[0].n).toBe(1);
  });

  it('400 : `champs` désigne le champ fautif, chemin compris', async () => {
    const { entetes } = await unCompteConnecte();
    const r = await remplacer(entetes, {
      ...complet,
      budget: { min: 50_000, max: 20_000 },
      mesures: { ...complet.mesures, taille: 12 },
    });
    expect(r.statusCode).toBe(400);
    const corps = r.json();
    expect(corps.code).toBe('REQUETE_INVALIDE');
    expect(Object.keys(corps.champs)).toEqual(
      expect.arrayContaining(['budget.min', 'mesures.taille']),
    );
  });

  it('400 : un champ absent est une faute — PUT n’a pas de « inchangé »', async () => {
    const { entetes } = await unCompteConnecte();
    const { couleurs: _oublie, ...incomplet } = complet;
    const r = await remplacer(entetes, incomplet);
    expect(r.statusCode).toBe(400);
    expect(r.json().champs).toHaveProperty('couleurs');
  });

  it('le prénom ne passe pas par ici : une clé `prenom` est refusée', async () => {
    const { entetes } = await unCompteConnecte();
    const r = await remplacer(entetes, { ...complet, prenom: 'Autre' });
    expect(r.statusCode).toBe(400);
  });

  it('un compte anonymisé ne reçoit plus de profil : la façade refuse, rien n’est écrit', async () => {
    const { utilisateur } = await unCompteConnecte();
    await base.proprietaire.query(
      `UPDATE app_user SET status = 'deleted', email = 'supprime+' || id || '@jp.invalid',
         first_name = NULL, last_name = NULL, phone = NULL, phone_verified_at = NULL,
         photo_url = NULL, birth_date = NULL,
         gender = NULL, password_fingerprint = NULL, deleted_at = now()
       WHERE id = $1`,
      [utilisateur.id],
    );
    await expect(
      profilAcheteur.remplacer(base.prisma, utilisateur.id, complet),
    ).rejects.toMatchObject({ code: 'NON_AUTHENTIFIE' });
    const { rows } = await base.proprietaire.query(
      `SELECT count(*)::int AS n FROM buyer_profile WHERE user_id = $1`,
      [utilisateur.id],
    );
    expect(rows[0].n).toBe(0);
  });
});
