/** F1.6 — l'écran « Stock », les corrections, l'historique, l'alerte de seuil. Spec : docs/specs/F1.6-stock.md */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { article as contrat, stock as contratStock } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { alertes } from '../src/modules/stock/index.js';
import { traiterAlertesStock, TACHE_ALERTES } from '../src/jobs/alertes-stock.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;
let jpeg: Buffer;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutesCatalogue(f, db, new Limiteur(), stockageMemoire()),
  });
  await app.ready();
  jpeg = await sharp({
    create: { width: 300, height: 300, channels: 3, background: { r: 90, g: 140, b: 30 } },
  })
    .jpeg()
    .toBuffer();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const cle = () => ({ 'idempotency-key': crypto.randomUUID() });

async function vendeuse(langue: 'fr' | 'mg' = 'fr') {
  const u = await base.prisma.user.create({
    data: { email: unEmailNeuf('stk'), language: langue },
  });
  const s = await ouvrirUneSession(base.prisma, u.id);
  const entetes = enTeteBearer(s.jetonAcces);
  const r = await app.inject({
    method: 'POST',
    url: contrat.PATHS.boutique,
    headers: { ...entetes, ...cle() },
    payload: { name: 'Chez Lova' },
  });
  expect(r.statusCode).toBe(201);
  return { u, entetes };
}

async function article(
  entetes: Record<string, string>,
  nom: string,
  extra: Record<string, unknown>,
): Promise<contrat.ArticleOwn> {
  const p = await app.inject({
    method: 'POST',
    url: contrat.PATHS.photos,
    headers: { ...entetes, ...cle(), 'content-type': 'image/jpeg' },
    payload: jpeg,
  });
  const r = await app.inject({
    method: 'POST',
    url: contrat.PATHS.articles,
    headers: { ...entetes, ...cle() },
    payload: {
      universeKey: 'mode',
      name: nom,
      priceAriary: 20_000,
      photoIds: [contrat.PhotoUploadedSchema.parse(p.json()).id],
      ...extra,
    },
  });
  expect(r.statusCode).toBe(201);
  return contrat.ArticleOwnSchema.parse(r.json());
}

const lister = (entetes: Record<string, string>, query = '') =>
  app.inject({ method: 'GET', url: `${contratStock.PATHS.stock}${query}`, headers: entetes });

const corriger = (entetes: Record<string, string>, id: string, corps: Record<string, unknown>) =>
  app.inject({
    method: 'PUT',
    url: contratStock.variantePath(id),
    headers: entetes,
    payload: corps,
  });

const seuil = (entetes: Record<string, string>, id: string, threshold: number) =>
  app.inject({
    method: 'PUT',
    url: `${contratStock.variantePath(id)}/seuil`,
    headers: entetes,
    payload: { threshold },
  });

const historique = (entetes: Record<string, string>, id: string, query = '') =>
  app.inject({
    method: 'GET',
    url: `${contratStock.variantePath(id)}/mouvements${query}`,
    headers: entetes,
  });

const enLigne = (articleId: string) =>
  base.prisma.article.update({
    where: { id: articleId },
    data: { status: 'online', publishedAt: new Date() },
  });

const notifications = (userId: string) =>
  base.prisma.notification.findMany({
    where: { recipientId: userId },
    orderBy: { createdAt: 'asc' },
    select: { type: true, title: true, channel: true },
  });

describe('F1.6 — RS-1, RS-2, la liste', () => {
  it('toutes les variantes actives, la plus basse en premier, le disponible = stock − réservé', async () => {
    const v = await vendeuse();
    const robe = await article(v.entetes, 'Robe', {
      variants: [
        { size: 'S', quantity: 4 },
        { size: 'M', quantity: 0 },
      ],
    });
    await article(v.entetes, 'Jupe', { quantity: 2 });
    const s = robe.variants.find((x) => x.size === 'S')!;
    await base.prisma.variant.update({ where: { id: s.id }, data: { reservedQuantity: 3 } });

    const r = await lister(v.entetes);
    expect(r.statusCode).toBe(200);
    const page = contratStock.StockListSchema.parse(r.json());
    expect(page.elements.map((l) => `${l.articleName}/${l.size}=${l.available}`)).toEqual([
      'Robe/M=0',
      'Robe/S=1',
      'Jupe/taille_unique=2',
    ]);
    expect(page.elements[1]).toMatchObject({ stock: 4, reserved: 3, available: 1, state: 'ok' });
    expect(page.elements[0]).toMatchObject({ state: 'out' });
    expect(page.elements[0]!.photo).toMatch(/160\.webp$/);
  });

  it('les filtres « rupture » et « sous le seuil » (rupture comprise)', async () => {
    const v = await vendeuse();
    const a = await article(v.entetes, 'Pagne', {
      variants: [
        { color: 'Rouge', quantity: 0 },
        { color: 'Vert', quantity: 2 },
        { color: 'Bleu', quantity: 9 },
      ],
    });
    const vert = a.variants.find((x) => x.color === 'Vert')!;
    await seuil(v.entetes, vert.id, 2);
    const noms = async (q: string) =>
      contratStock.StockListSchema.parse((await lister(v.entetes, q)).json()).elements.map(
        (l) => l.color,
      );
    expect(await noms('?filtre=out')).toEqual(['Rouge']);
    expect(await noms('?filtre=low')).toEqual(['Rouge', 'Vert']);
    expect(await noms('?filtre=nimportequoi')).toEqual(['Rouge', 'Vert', 'Bleu']);
  });

  it('D2 — paginée par 20, sans doublon ni trou', async () => {
    const v = await vendeuse();
    await article(v.entetes, 'Lot', {
      variants: Array.from({ length: 25 }, (_, i) => ({ size: String(30 + i), quantity: i % 4 })),
    });
    const p1 = contratStock.StockListSchema.parse((await lister(v.entetes)).json());
    expect(p1.elements).toHaveLength(20);
    const p2 = contratStock.StockListSchema.parse(
      (await lister(v.entetes, `?curseur=${p1.curseurSuivant}`)).json(),
    );
    expect(p2.elements).toHaveLength(5);
    expect(p2.curseurSuivant).toBeNull();
    const tous = [...p1.elements, ...p2.elements];
    expect(new Set(tous.map((l) => l.variantId)).size).toBe(25);
    const dispos = tous.map((l) => l.available);
    expect(dispos).toEqual([...dispos].sort((x, y) => x - y));
  });

  it('les variantes d’une autre boutique n’y sont pas', async () => {
    const a = await vendeuse();
    const b = await vendeuse();
    await article(a.entetes, 'Chez A', { quantity: 1 });
    const page = contratStock.StockListSchema.parse((await lister(b.entetes)).json());
    expect(page.elements).toEqual([]);
  });
});

describe('F1.6 — RS-3, RS-4, corriger une quantité', () => {
  it('un réassort écrit une entrée, une perte un ajustement, le motif en référence', async () => {
    const v = await vendeuse();
    const a = await article(v.entetes, 'Sac', { quantity: 3 });
    const id = a.variants[0]!.id;
    const r1 = await corriger(v.entetes, id, { quantity: 8, expectedStock: 3, reason: 'reassort' });
    expect(r1.statusCode).toBe(200);
    expect(contratStock.StockRowSchema.parse(r1.json())).toMatchObject({ stock: 8, available: 8 });
    await corriger(v.entetes, id, { quantity: 6, expectedStock: 8, reason: 'perte' });
    const mouvements = await base.prisma.stockMovement.findMany({
      where: { variantId: id },
      orderBy: { id: 'asc' },
      select: { type: true, quantityDelta: true, reference: true },
    });
    expect(mouvements).toEqual([
      { type: 'intake', quantityDelta: 3, reference: 'creation' },
      { type: 'intake', quantityDelta: 5, reference: 'reassort' },
      { type: 'adjustment', quantityDelta: -2, reference: 'perte' },
    ]);
  });

  it('un motif contraire au sens : 400 sur `reason`', async () => {
    const v = await vendeuse();
    const a = await article(v.entetes, 'Sac', { quantity: 3 });
    const r = await corriger(v.entetes, a.variants[0]!.id, {
      quantity: 1,
      expectedStock: 3,
      reason: 'reassort',
    });
    expect(r.statusCode).toBe(400);
    expect(r.json().champs).toMatchObject({ reason: 'incoherent' });
  });

  it('RS-4 — le stock a bougé entre-temps : 409 STOCK_MODIFIE, rien n’est écrit', async () => {
    const v = await vendeuse();
    const a = await article(v.entetes, 'Sac', { quantity: 3 });
    const id = a.variants[0]!.id;
    await base.prisma.variant.update({ where: { id }, data: { stockQuantity: 2 } });
    const r = await corriger(v.entetes, id, { quantity: 5, expectedStock: 3, reason: 'reassort' });
    expect(r.statusCode).toBe(409);
    expect(r.json()).toMatchObject({ code: 'STOCK_MODIFIE' });
    expect(r.json().message).toContain('2');
    expect((await base.prisma.variant.findUniqueOrThrow({ where: { id } })).stockQuantity).toBe(2);
  });

  it('rejouée après une coupure, la correction trouve sa cible atteinte et n’écrit rien', async () => {
    const v = await vendeuse();
    const a = await article(v.entetes, 'Sac', { quantity: 3 });
    const id = a.variants[0]!.id;
    const corps = { quantity: 4, expectedStock: 3, reason: 'correction' };
    expect((await corriger(v.entetes, id, corps)).statusCode).toBe(200);
    expect((await corriger(v.entetes, id, corps)).statusCode).toBe(200);
    expect(await base.prisma.stockMovement.count({ where: { variantId: id } })).toBe(2);
  });

  it('jamais sous le réservé : 409 VARIANTE_RESERVEE', async () => {
    const v = await vendeuse();
    const a = await article(v.entetes, 'Sac', { quantity: 3 });
    const id = a.variants[0]!.id;
    await base.prisma.variant.update({ where: { id }, data: { reservedQuantity: 2 } });
    const r = await corriger(v.entetes, id, { quantity: 1, expectedStock: 3, reason: 'perte' });
    expect(r.statusCode).toBe(409);
    expect(r.json()).toMatchObject({ code: 'VARIANTE_RESERVEE' });
  });

  it('la variante d’une autre boutique, ou archivée : 404', async () => {
    const a = await vendeuse();
    const b = await vendeuse();
    const art = await article(a.entetes, 'Sac', { quantity: 3 });
    const id = art.variants[0]!.id;
    const corps = { quantity: 9, expectedStock: 3, reason: 'reassort' };
    expect((await corriger(b.entetes, id, corps)).statusCode).toBe(404);
    expect((await seuil(b.entetes, id, 2)).statusCode).toBe(404);
    expect((await historique(b.entetes, id)).statusCode).toBe(404);
    await app.inject({
      method: 'PUT',
      url: contrat.grillePath(art.id),
      headers: a.entetes,
      payload: { variants: [{ size: 'M', quantity: 1 }] },
    });
    expect((await corriger(a.entetes, id, { ...corps, expectedStock: 0 })).statusCode).toBe(404);
  });
});

describe('F1.6 — RS-5, l’historique', () => {
  it('du plus récent au plus ancien, avec les motifs ; la somme est le stock', async () => {
    const v = await vendeuse();
    const a = await article(v.entetes, 'Sac', { quantity: 3 });
    const id = a.variants[0]!.id;
    await corriger(v.entetes, id, { quantity: 7, expectedStock: 3, reason: 'reassort' });
    await corriger(v.entetes, id, { quantity: 5, expectedStock: 7, reason: 'correction' });
    // Une vente, écrite par son propre chemin (F3) : pas de motif.
    await base.prisma.$transaction([
      base.prisma.variant.update({ where: { id }, data: { stockQuantity: 4 } }),
      base.prisma.stockMovement.create({
        data: { variantId: id, type: 'sale', quantityDelta: -1 },
      }),
    ]);
    const page = contratStock.StockMovementListSchema.parse(
      (await historique(v.entetes, id)).json(),
    );
    expect(page.elements.map((m) => `${m.type}:${m.delta}:${m.reason}`)).toEqual([
      'sale:-1:null',
      'adjustment:-2:correction',
      'intake:4:reassort',
      'intake:3:creation',
    ]);
    const somme = page.elements.reduce((t, m) => t + m.delta, 0);
    expect(somme).toBe(
      (await base.prisma.variant.findUniqueOrThrow({ where: { id } })).stockQuantity,
    );
  });

  it('reste lisible après l’archivage de la variante', async () => {
    const v = await vendeuse();
    const a = await article(v.entetes, 'Sac', { quantity: 3 });
    await app.inject({
      method: 'PUT',
      url: contrat.grillePath(a.id),
      headers: v.entetes,
      payload: { variants: [{ size: 'L', quantity: 1 }] },
    });
    const r = await historique(v.entetes, a.variants[0]!.id);
    expect(r.statusCode).toBe(200);
    expect(contratStock.StockMovementListSchema.parse(r.json()).elements).toHaveLength(2);
  });
});

describe('F1.6 — RS-6, RS-7, l’alerte de seuil', () => {
  it('une alerte par franchissement, réarmée au-dessus du seuil', async () => {
    const v = await vendeuse();
    const a = await article(v.entetes, 'Robe wax', {
      variants: [{ size: 'M', color: 'Bleu', quantity: 5 }],
    });
    await enLigne(a.id);
    const id = a.variants[0]!.id;
    expect((await seuil(v.entetes, id, 2)).statusCode).toBe(200);

    await alertes.balayer(base.prisma);
    expect(await notifications(v.u.id)).toEqual([]);

    await corriger(v.entetes, id, { quantity: 2, expectedStock: 5, reason: 'correction' });
    await alertes.balayer(base.prisma);
    await alertes.balayer(base.prisma); // rejoué : rien de plus
    expect(await notifications(v.u.id)).toEqual([
      { type: 'stock.seuil', title: 'Robe wax · M · Bleu : plus que 2', channel: 'in_app' },
    ]);

    // Toujours sous le seuil : pas de seconde alerte, même en rupture.
    await corriger(v.entetes, id, { quantity: 0, expectedStock: 2, reason: 'perte' });
    await alertes.balayer(base.prisma);
    expect(await notifications(v.u.id)).toHaveLength(1);

    // Repassée au-dessus : réarmée ; redescendue : une nouvelle alerte.
    await corriger(v.entetes, id, { quantity: 6, expectedStock: 0, reason: 'reassort' });
    const bilan = await alertes.balayer(base.prisma);
    expect(bilan.rearmees).toBeGreaterThanOrEqual(1);
    await corriger(v.entetes, id, { quantity: 0, expectedStock: 6, reason: 'correction' });
    await alertes.balayer(base.prisma);
    const toutes = await notifications(v.u.id);
    expect(toutes).toHaveLength(2);
    expect(toutes[1]).toMatchObject({
      type: 'stock.rupture',
      title: 'Robe wax · M · Bleu : en rupture',
    });
  });

  it('le disponible compte, pas le stock seul : une réservation déclenche l’alerte', async () => {
    const v = await vendeuse();
    const a = await article(v.entetes, 'Sac', { quantity: 3 });
    await enLigne(a.id);
    const id = a.variants[0]!.id;
    await base.prisma.variant.update({ where: { id }, data: { reservedQuantity: 3 } });
    await alertes.balayer(base.prisma);
    expect((await notifications(v.u.id)).map((n) => n.type)).toEqual(['stock.rupture']);
  });

  it('un brouillon n’alerte pas ; le texte suit la langue du compte', async () => {
    const v = await vendeuse('mg');
    const brouillon = await article(v.entetes, 'Brouillon', { quantity: 0 });
    const enVente = await article(v.entetes, 'Kapa', { quantity: 0 });
    await enLigne(enVente.id);
    await alertes.balayer(base.prisma);
    const n = await notifications(v.u.id);
    expect(n).toEqual([{ type: 'stock.rupture', title: 'Kapa : lany', channel: 'in_app' }]);
    expect(brouillon.status).toBe('draft');
  });

  it('le travail `alertes-stock` relaie au balayage, et ignore les autres tâches', async () => {
    const v = await vendeuse();
    const a = await article(v.entetes, 'Tresse', { quantity: 0 });
    await enLigne(a.id);
    const traiter = traiterAlertesStock(base.prisma);
    await traiter({ name: 'autre' } as never);
    expect(await notifications(v.u.id)).toEqual([]);
    await traiter({ name: TACHE_ALERTES } as never);
    expect(await notifications(v.u.id)).toHaveLength(1);
  });
});
