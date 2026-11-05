/**
 * V2-6 — les questions publiques sur une fiche (F1.20) : poser avec un
 * compte, lire sans, refus nommés (numéro, autre messagerie, sa propre
 * fiche), réponse publique, notifications des deux côtés, masquage.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { article as contratArticle, question as contrat } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;
const stockage = stockageMemoire();
let jpeg: Buffer;
const ROBES = '01920000-0000-7000-8000-000000000102';
const cle = () => ({ 'idempotency-key': crypto.randomUUID() });

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutesCatalogue(f, db, new Limiteur(), stockage),
  });
  await app.ready();
  jpeg = await sharp({
    create: { width: 200, height: 200, channels: 3, background: { r: 1, g: 2, b: 3 } },
  })
    .jpeg()
    .toBuffer();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

async function compte(prenom: string | null, langue: 'fr' | 'mg' = 'fr') {
  const u = await base.prisma.user.create({
    data: { email: unEmailNeuf('q'), firstName: prenom, language: langue },
  });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { u, entetes: enTeteBearer(s.jetonAcces) };
}

async function boutiqueAvecArticle() {
  const v = await compte('Tiana');
  const b = await app.inject({
    method: 'POST',
    url: contratArticle.PATHS.boutique,
    headers: { ...v.entetes, ...cle() },
    payload: { name: `Boutique ${crypto.randomUUID().slice(0, 6)}` },
  });
  const p = await app.inject({
    method: 'POST',
    url: contratArticle.PATHS.photos,
    headers: { ...v.entetes, ...cle(), 'content-type': 'image/jpeg' },
    payload: jpeg,
  });
  const a = await app.inject({
    method: 'POST',
    url: contratArticle.PATHS.articles,
    headers: { ...v.entetes, ...cle() },
    payload: {
      universeKey: 'mode',
      name: 'Robe lin',
      priceAriary: 40_000,
      photoIds: [p.json().id],
      quantity: 1,
      categoryId: ROBES,
    },
  });
  const id = a.json().id as string;
  await app.inject({
    method: 'PATCH',
    url: contratArticle.PATHS.statut(id),
    headers: v.entetes,
    payload: { status: 'online' },
  });
  return { ...v, boutique: b.json() as { id: string; name: string }, articleId: id };
}

const poser = (entetes: Record<string, string>, articleId: string, text: string) =>
  app.inject({
    method: 'POST',
    url: contrat.PATHS.questions(articleId),
    headers: entetes,
    payload: { text },
  });

describe('V2-6 — les questions publiques (F1.20)', () => {
  it('poser avec un compte ; la boutique est prévenue ; lire sans compte', async () => {
    const v = await boutiqueAvecArticle();
    const a = await compte('Hanta');
    const r = await poser(a.entetes, v.articleId, 'La taille M taille-t-elle grand ?');
    expect(r.statusCode).toBe(201);
    expect(contrat.QuestionSchema.parse(r.json())).toMatchObject({
      author: 'Hanta',
      reply: null,
      mine: true,
    });
    const n = await base.prisma.notification.findMany({
      where: { recipientId: v.u.id, type: 'question.nouvelle' },
    });
    expect(n).toHaveLength(1);
    expect(n[0]?.title).toBe('Nouvelle question : Robe lin');

    const sans = await app.inject({ method: 'GET', url: contrat.PATHS.questions(v.articleId) });
    const page = contrat.QuestionPageSchema.parse(sans.json());
    expect(page.count).toBe(1);
    expect(page.elements[0]).toMatchObject({
      mine: false,
      text: 'La taille M taille-t-elle grand ?',
    });
    // Aucune adresse ni numéro dans ce qui sort.
    expect(Object.keys(sans.json().elements[0]).sort()).toEqual(
      ['at', 'author', 'id', 'mine', 'reply', 'text'].sort(),
    );
    expect(
      (
        await app.inject({
          method: 'POST',
          url: contrat.PATHS.questions(v.articleId),
          payload: { text: 'x' },
        })
      ).statusCode,
    ).toBe(401);
  });

  it('CA5 — un numéro ou une autre messagerie : refus nommé ; sa propre fiche : 409', async () => {
    const v = await boutiqueAvecArticle();
    const a = await compte('Hanta');
    const tel = await poser(a.entetes, v.articleId, 'Appelez-moi au 034 12 345 67');
    expect(tel.statusCode).toBe(400);
    expect(tel.json().champs).toMatchObject({ text: 'coordonnees' });
    const wa = await poser(a.entetes, v.articleId, 'On continue sur WhatsApp ?');
    expect(wa.json().champs).toMatchObject({ text: 'sortie' });
    const soi = await poser(v.entetes, v.articleId, 'Une question à moi-même');
    expect(soi.statusCode).toBe(409);
    expect(soi.json().code).toBe('QUESTION_SOI');
    expect((await poser(a.entetes, crypto.randomUUID(), 'Bonjour')).statusCode).toBe(404);
  });

  it('la boutique répond : publique, datée, l’acheteuse prévenue une fois ; répondues d’abord', async () => {
    const v = await boutiqueAvecArticle();
    const a = await compte('Hanta', 'mg');
    const q1 = contrat.QuestionSchema.parse(
      (await poser(a.entetes, v.articleId, 'Première ?')).json(),
    );
    await poser(a.entetes, v.articleId, 'Deuxième ?');

    const aRepondre = contrat.QuestionOwnPageSchema.parse(
      (await app.inject({ method: 'GET', url: contrat.PATHS.boutique, headers: v.entetes })).json(),
    );
    expect(aRepondre.unanswered).toBe(2);
    expect(aRepondre.elements[0]?.article).toMatchObject({ id: v.articleId, name: 'Robe lin' });

    for (const texte of ['Oui, prenez la taille en dessous.', 'Oui, une taille en dessous.']) {
      const r = await app.inject({
        method: 'PUT',
        url: contrat.PATHS.reponse(q1.id),
        headers: v.entetes,
        payload: { text: texte },
      });
      expect(r.statusCode).toBe(200);
    }
    const notifs = await base.prisma.notification.findMany({
      where: { recipientId: a.u.id, type: 'question.reponse' },
    });
    expect(notifs).toHaveLength(1);
    expect(notifs[0]?.title).toContain('namaly');

    const fiche = contrat.QuestionPageSchema.parse(
      (
        await app.inject({
          method: 'GET',
          url: contrat.PATHS.questions(v.articleId),
          headers: a.entetes,
        })
      ).json(),
    );
    expect(fiche.elements.map((q) => q.text)).toEqual(['Première ?', 'Deuxième ?']);
    expect(fiche.elements[0]?.reply?.text).toBe('Oui, une taille en dessous.');
    expect(fiche.elements.every((q) => q.mine)).toBe(true);

    const restantes = contrat.QuestionOwnPageSchema.parse(
      (await app.inject({ method: 'GET', url: contrat.PATHS.boutique, headers: v.entetes })).json(),
    );
    expect(restantes.unanswered).toBe(1);
  });

  it('masquer : la fiche ne la montre plus ; une autre boutique ne touche à rien', async () => {
    const v = await boutiqueAvecArticle();
    const autre = await boutiqueAvecArticle();
    const a = await compte('Hanta');
    const q = contrat.QuestionSchema.parse(
      (await poser(a.entetes, v.articleId, 'Visible ?')).json(),
    );
    const refus = await app.inject({
      method: 'PATCH',
      url: contrat.PATHS.moderer(q.id),
      headers: autre.entetes,
      payload: { hidden: true },
    });
    expect(refus.statusCode).toBe(404);
    const r = await app.inject({
      method: 'PATCH',
      url: contrat.PATHS.moderer(q.id),
      headers: v.entetes,
      payload: { hidden: true },
    });
    expect(contrat.QuestionOwnSchema.parse(r.json()).hidden).toBe(true);
    const fiche = (
      await app.inject({ method: 'GET', url: contrat.PATHS.questions(v.articleId) })
    ).json();
    expect(fiche.count).toBe(0);
    expect(fiche.elements).toEqual([]);
  });
});
