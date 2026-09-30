/** F3.3 — le carnet d'adresses de livraison. Spec : docs/specs/F3.3-adresses.md §5 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { address as contrat } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { ErreurMetier } from '../src/plateforme/erreurs.js';
import { enregistrerRoutesLivraison } from '../src/modules/livraison/routes.js';
import * as adresses from '../src/modules/livraison/adresses.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutesLivraison(f, db, new Limiteur()),
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const cle = () => ({ 'idempotency-key': crypto.randomUUID() });

async function titulaire() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('adr') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { id: u.id, entetes: enTeteBearer(s.jetonAcces) };
}

const ajouter = (entetes: Record<string, string>, payload: object) =>
  app.inject({
    method: 'POST',
    url: contrat.PATHS.adresses,
    headers: { ...entetes, ...cle() },
    payload,
  });

const lire = (entetes: Record<string, string>) =>
  app.inject({ method: 'GET', url: contrat.PATHS.adresses, headers: entetes });

const MAISON = {
  label: 'Maison',
  neighborhood: 'Analamahitsy',
  landmarks: 'Près de l’épicerie Tsara, portail bleu',
  recipientPhone: '+261 34 12 345 67',
};

describe('F3.3 — le carnet', () => {
  it('créer, lire, modifier, supprimer ; la supprimée reste en base', async () => {
    const a = await titulaire();
    const cree = await ajouter(a.entetes, MAISON);
    expect(cree.statusCode).toBe(201);
    const adresse = contrat.AddressSchema.parse(cree.json());
    expect(adresse.recipientPhone).toBe('0341234567');

    const travail = await ajouter(a.entetes, { label: 'Travail', neighborhood: 'Antaninarenina' });
    const carnet = contrat.AddressBookSchema.parse((await lire(a.entetes)).json());
    expect(carnet.items.map((x) => x.label)).toEqual(['Travail', 'Maison']);
    expect(carnet.max).toBe(10);

    const modif = await app.inject({
      method: 'PATCH',
      url: contrat.PATHS.adresse(adresse.id),
      headers: { ...a.entetes, ...cle() },
      payload: { neighborhood: 'Ivandry', recipientPhone: null },
    });
    expect(modif.statusCode).toBe(200);
    expect(modif.json()).toMatchObject({
      neighborhood: 'Ivandry',
      recipientPhone: null,
      landmarks: MAISON.landmarks,
    });

    const supp = () =>
      app.inject({
        method: 'DELETE',
        url: contrat.PATHS.adresse(adresse.id),
        headers: a.entetes,
      });
    expect((await supp()).statusCode).toBe(204);
    expect((await supp()).statusCode).toBe(204);
    const apres = contrat.AddressBookSchema.parse((await lire(a.entetes)).json());
    expect(apres.items.map((x) => x.id)).toEqual([travail.json<{ id: string }>().id]);
    const ligne = await base.prisma.address.findUniqueOrThrow({ where: { id: adresse.id } });
    expect(ligne.supprimeeLe).not.toBeNull();
  });

  it('la même clé rejouée ne crée qu’une adresse', async () => {
    const a = await titulaire();
    const k = cle();
    const envoyer = () =>
      app.inject({
        method: 'POST',
        url: contrat.PATHS.adresses,
        headers: { ...a.entetes, ...k },
        payload: MAISON,
      });
    const [r1, r2] = [await envoyer(), await envoyer()];
    expect(r1.json<{ id: string }>().id).toBe(r2.json<{ id: string }>().id);
    expect(await base.prisma.address.count({ where: { userId: a.id } })).toBe(1);
  });

  it.each([
    ['un code postal', { ...MAISON, postalCode: '101' }],
    ['un champ inconnu', { ...MAISON, ville: 'Tana' }],
    ['un numéro fixe', { ...MAISON, recipientPhone: '020 22 123 45' }],
    [
      'un quartier d’un seul caractère (revue : compté comme la base)',
      { ...MAISON, neighborhood: '🏠' },
    ],
  ])('refuse %s (400)', async (_quoi, payload) => {
    const a = await titulaire();
    expect((await ajouter(a.entetes, payload)).statusCode).toBe(400);
  });

  it('sans compte : 401', async () => {
    const r = await app.inject({ method: 'GET', url: contrat.PATHS.adresses });
    expect(r.statusCode).toBe(401);
  });
});

describe('F3.3 — RD-2, dix au plus', () => {
  it('la onzième : 409 ADRESSES_TROP_NOMBREUSES ; une supprimée libère une place', async () => {
    const a = await titulaire();
    for (let i = 0; i < 10; i++) {
      expect(
        (await ajouter(a.entetes, { label: `A${i}`, neighborhood: 'Ivandry' })).statusCode,
      ).toBe(201);
    }
    const onzieme = await ajouter(a.entetes, { label: 'Trop', neighborhood: 'Ivandry' });
    expect(onzieme.statusCode).toBe(409);
    expect(onzieme.json()).toMatchObject({ code: 'ADRESSES_TROP_NOMBREUSES' });
    const [premiere] = contrat.AddressBookSchema.parse((await lire(a.entetes)).json()).items;
    await app.inject({
      method: 'DELETE',
      url: contrat.PATHS.adresse(premiere!.id),
      headers: a.entetes,
    });
    expect(
      (await ajouter(a.entetes, { label: 'Encore', neighborhood: 'Ivandry' })).statusCode,
    ).toBe(201);
  });

  it('à neuf, dix ajouts simultanés : jamais plus de dix', async () => {
    const a = await titulaire();
    for (let i = 0; i < 9; i++) {
      await adresses.creer(base.prisma, a.id, { label: `A${i}`, neighborhood: 'Ivandry' });
    }
    const r = await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) =>
        adresses.creer(base.prisma, a.id, { label: `B${i}`, neighborhood: 'Ivandry' }),
      ),
    );
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    for (const x of r) {
      if (x.status === 'rejected') {
        expect(x.reason).toBeInstanceOf(ErreurMetier);
        expect((x.reason as ErreurMetier).code).toBe('ADRESSES_TROP_NOMBREUSES');
      }
    }
    expect(await base.prisma.address.count({ where: { userId: a.id, supprimeeLe: null } })).toBe(
      10,
    );
  });
});

describe('F3.3 — RD-5, privée', () => {
  it('l’adresse d’un autre compte : 404 en modification et suppression, absente du carnet', async () => {
    const a = await titulaire();
    const b = await titulaire();
    const id = (await ajouter(a.entetes, MAISON)).json<{ id: string }>().id;
    const patch = await app.inject({
      method: 'PATCH',
      url: contrat.PATHS.adresse(id),
      headers: { ...b.entetes, ...cle() },
      payload: { label: 'Volée' },
    });
    expect(patch.statusCode).toBe(404);
    const del = await app.inject({
      method: 'DELETE',
      url: contrat.PATHS.adresse(id),
      headers: b.entetes,
    });
    expect(del.statusCode).toBe(404);
    expect(contrat.AddressBookSchema.parse((await lire(b.entetes)).json()).items).toEqual([]);
    const ligne = await base.prisma.address.findUniqueOrThrow({ where: { id } });
    expect(ligne.libelle).toBe('Maison');
    expect(ligne.supprimeeLe).toBeNull();
  });

  it('un identifiant qui n’est pas un uuid, une adresse supprimée : 404 en modification', async () => {
    const a = await titulaire();
    const id = (await ajouter(a.entetes, MAISON)).json<{ id: string }>().id;
    await app.inject({ method: 'DELETE', url: contrat.PATHS.adresse(id), headers: a.entetes });
    for (const cible of [id, 'pas-un-uuid']) {
      const r = await app.inject({
        method: 'PATCH',
        url: contrat.PATHS.adresse(cible),
        headers: { ...a.entetes, ...cle() },
        payload: { label: 'Retour' },
      });
      expect(r.statusCode).toBe(404);
    }
  });
});
