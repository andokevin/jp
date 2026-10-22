/** F1.2 — la grille de variantes, le stock par variante. Spec : docs/specs/F1.2-variantes.md */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { article as contrat } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { service as stock } from '../src/modules/stock/index.js';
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
    create: { width: 400, height: 400, channels: 3, background: { r: 20, g: 40, b: 160 } },
  })
    .jpeg()
    .toBuffer();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const cle = () => ({ 'idempotency-key': crypto.randomUUID() });

async function vendeuse() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('var') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  const entetes = enTeteBearer(s.jetonAcces);
  const r = await app.inject({
    method: 'POST',
    url: contrat.PATHS.boutique,
    headers: { ...entetes, ...cle() },
    payload: { name: 'Chez Voahangy' },
  });
  expect(r.statusCode).toBe(201);
  return { u, entetes };
}

async function photo(entetes: Record<string, string>): Promise<string> {
  const r = await app.inject({
    method: 'POST',
    url: contrat.PATHS.photos,
    headers: { ...entetes, ...cle(), 'content-type': 'image/jpeg' },
    payload: jpeg,
  });
  expect(r.statusCode).toBe(201);
  return contrat.PhotoUploadedSchema.parse(r.json()).id;
}

async function creer(entetes: Record<string, string>, extra: Record<string, unknown>) {
  return app.inject({
    method: 'POST',
    url: contrat.PATHS.articles,
    headers: { ...entetes, ...cle() },
    payload: {
      universeKey: 'mode',
      name: 'Robe wax',
      priceAriary: 45_000,
      photoIds: [await photo(entetes)],
      ...extra,
    },
  });
}

const grille = (entetes: Record<string, string>, id: string, variants: unknown[]) =>
  app.inject({
    method: 'PUT',
    url: contrat.grillePath(id),
    headers: entetes,
    payload: { variants },
  });

/** Une fiche créée avec une quantité simple (F1.1). */
async function ficheSimple(entetes: Record<string, string>, quantity = 3) {
  const r = await creer(entetes, { quantity });
  expect(r.statusCode).toBe(201);
  return contrat.ArticleOwnSchema.parse(r.json());
}

const mouvements = (variantId: string) =>
  base.prisma.stockMovement.findMany({
    where: { variantId },
    orderBy: { createdAt: 'asc' },
    select: { type: true, quantityDelta: true },
  });

const resume = (f: contrat.ArticleOwn) =>
  f.variants.map((v) => `${contrat.libelleVariante(v.size, v.color)}=${v.stock}`);

describe('F1.2 — RV-7, créer avec une grille', () => {
  it('chaque case devient une variante, normalisée, avec son mouvement d’entrée', async () => {
    const v = await vendeuse();
    const r = await creer(v.entetes, {
      variants: [
        { size: 'l', color: 'bleu', quantity: 1 },
        { size: 'S', color: 'Bleu', quantity: 2 },
        { size: 's', color: 'noir', quantity: 0 },
        { size: 'L', color: 'Noir', quantity: 4 },
      ],
    });
    expect(r.statusCode).toBe(201);
    const f = contrat.ArticleOwnSchema.parse(r.json());
    // RV-8 — l'ordre du vêtement, pas l'ordre reçu.
    expect(resume(f)).toEqual(['S · Bleu=2', 'S · Noir=0', 'L · Bleu=1', 'L · Noir=4']);
    // RV-5 — la variante à zéro est là, épuisée, pas cachée.
    expect(f.variants.find((x) => x.color === 'Noir' && x.size === 'S')?.soldOut).toBe(true);
    expect(f.soldOut).toBe(false);
    const sBleu = f.variants[0]!;
    expect(await mouvements(sBleu.id)).toEqual([{ type: 'intake', quantityDelta: 2 }]);
  });

  it('une quantité ET une grille : 400 sur `variants`', async () => {
    const v = await vendeuse();
    const r = await creer(v.entetes, { quantity: 1, variants: [{ size: 'M', quantity: 1 }] });
    expect(r.statusCode).toBe(400);
    expect(r.json().champs).toMatchObject({ variants: 'quantite_ou_grille' });
  });

  it('RV-2 — une grille incohérente : 400, le motif nommé', async () => {
    const v = await vendeuse();
    const r = await creer(v.entetes, {
      variants: [
        { size: 'M', color: 'Bleu', quantity: 1 },
        { size: 'L', quantity: 1 },
      ],
    });
    expect(r.statusCode).toBe(400);
    expect(r.json().champs).toMatchObject({ variants: 'couleur_partielle' });
  });
});

describe('F1.2 — D1, remplacer la grille', () => {
  it('la variante taille_unique laisse place aux tailles : stock à zéro, archivée', async () => {
    const v = await vendeuse();
    const f = await ficheSimple(v.entetes, 3);
    const unique = f.variants[0]!;
    const r = await grille(v.entetes, f.id, [
      { size: 'M', quantity: 2 },
      { size: 'S', quantity: 1 },
    ]);
    expect(r.statusCode).toBe(200);
    expect(resume(contrat.ArticleOwnSchema.parse(r.json()))).toEqual(['S=1', 'M=2']);
    const archivee = await base.prisma.variant.findUniqueOrThrow({ where: { id: unique.id } });
    expect(archivee.archivedAt).not.toBeNull();
    expect(archivee.stockQuantity).toBe(0);
    // RV-3 — l'entrée de F1.1, puis l'ajustement qui la ramène à zéro.
    expect(await mouvements(unique.id)).toEqual([
      { type: 'intake', quantityDelta: 3 },
      { type: 'adjustment', quantityDelta: -3 },
    ]);
  });

  it('RV-3 — une quantité changée écrit l’écart, une quantité inchangée n’écrit rien', async () => {
    const v = await vendeuse();
    const f = await ficheSimple(v.entetes, 3);
    await grille(v.entetes, f.id, [
      { size: 'M', quantity: 5 },
      { size: 'L', quantity: 2 },
    ]);
    const r = await grille(v.entetes, f.id, [
      { size: 'M', quantity: 1 },
      { size: 'L', quantity: 2 },
    ]);
    const apres = contrat.ArticleOwnSchema.parse(r.json());
    const m = apres.variants.find((x) => x.size === 'M')!;
    const l = apres.variants.find((x) => x.size === 'L')!;
    expect(await mouvements(m.id)).toEqual([
      { type: 'intake', quantityDelta: 5 },
      { type: 'adjustment', quantityDelta: -4 },
    ]);
    expect(await mouvements(l.id)).toEqual([{ type: 'intake', quantityDelta: 2 }]);
  });

  it('D5 — rejouer la même grille ne change rien', async () => {
    const v = await vendeuse();
    const f = await ficheSimple(v.entetes);
    const cases = [{ size: 'M', color: 'Rouge', quantity: 2 }];
    const a = await grille(v.entetes, f.id, cases);
    const b = await grille(v.entetes, f.id, cases);
    expect(b.statusCode).toBe(200);
    expect(b.json()).toEqual(a.json());
  });

  it('RV-6 — remise dans la grille, une variante archivée est réactivée (même identifiant)', async () => {
    const v = await vendeuse();
    const f = await ficheSimple(v.entetes, 2);
    const unique = f.variants[0]!;
    await grille(v.entetes, f.id, [{ size: 'M', quantity: 1 }]);
    const r = await grille(v.entetes, f.id, [{ quantity: 4 }]);
    const apres = contrat.ArticleOwnSchema.parse(r.json());
    expect(apres.variants).toHaveLength(1);
    expect(apres.variants[0]).toMatchObject({ id: unique.id, size: contrat.SIZE_ONE, stock: 4 });
  });
});

describe('F1.2 — RV-4, jamais sous le réservé', () => {
  async function avecReserve() {
    const v = await vendeuse();
    const f = await ficheSimple(v.entetes, 1);
    const r = await grille(v.entetes, f.id, [
      { size: 'M', color: 'Bleu', quantity: 3 },
      { size: 'L', color: 'Bleu', quantity: 1 },
    ]);
    const fiche = contrat.ArticleOwnSchema.parse(r.json());
    const m = fiche.variants.find((x) => x.size === 'M')!;
    await base.prisma.variant.update({ where: { id: m.id }, data: { reservedQuantity: 2 } });
    return { v, fiche, m };
  }

  it('une cible sous le réservé : 409, la variante nommée, rien n’est écrit', async () => {
    const { v, fiche, m } = await avecReserve();
    const r = await grille(v.entetes, fiche.id, [
      { size: 'M', color: 'Bleu', quantity: 1 },
      { size: 'L', color: 'Bleu', quantity: 9 },
    ]);
    expect(r.statusCode).toBe(409);
    expect(r.json()).toMatchObject({ code: 'VARIANTE_RESERVEE' });
    expect(r.json().message).toContain('M · Bleu');
    const l = fiche.variants.find((x) => x.size === 'L')!;
    expect(
      (await base.prisma.variant.findUniqueOrThrow({ where: { id: l.id } })).stockQuantity,
    ).toBe(1);
    expect(
      (await base.prisma.variant.findUniqueOrThrow({ where: { id: m.id } })).stockQuantity,
    ).toBe(3);
  });

  it('une variante réservée ne se retire pas de la grille', async () => {
    const { v, fiche, m } = await avecReserve();
    const r = await grille(v.entetes, fiche.id, [{ size: 'L', color: 'Bleu', quantity: 1 }]);
    expect(r.statusCode).toBe(409);
    expect(
      (await base.prisma.variant.findUniqueOrThrow({ where: { id: m.id } })).archivedAt,
    ).toBeNull();
  });

  it('égale au réservé, la cible passe : la variante est épuisée, pas cachée (RV-5)', async () => {
    const { v, fiche } = await avecReserve();
    const r = await grille(v.entetes, fiche.id, [
      { size: 'M', color: 'Bleu', quantity: 2 },
      { size: 'L', color: 'Bleu', quantity: 1 },
    ]);
    expect(r.statusCode).toBe(200);
    const m = contrat.ArticleOwnSchema.parse(r.json()).variants.find((x) => x.size === 'M')!;
    expect(m).toMatchObject({ stock: 2, reserved: 2, soldOut: true });
  });
});

describe('F1.2 — la grille d’une autre boutique', () => {
  it('404, et l’article d’autrui est intact', async () => {
    const a = await vendeuse();
    const b = await vendeuse();
    const f = await ficheSimple(a.entetes, 2);
    const r = await grille(b.entetes, f.id, [{ size: 'M', quantity: 9 }]);
    expect(r.statusCode).toBe(404);
    const encore = await base.prisma.variant.findMany({ where: { articleId: f.id } });
    expect(encore.map((x) => x.stockQuantity)).toEqual([2]);
  });

  it('un identifiant qui n’est pas un UUID : 404', async () => {
    const a = await vendeuse();
    expect((await grille(a.entetes, 'pas-un-uuid', [{ quantity: 1 }])).statusCode).toBe(404);
  });
});

describe('F1.2 — D6, stock.ajuster', () => {
  it('rend l’écart et n’écrit rien quand la cible est atteinte', async () => {
    const v = await vendeuse();
    const f = await ficheSimple(v.entetes, 3);
    const id = f.variants[0]!.id;
    const ecarts = await base.prisma.$transaction(async (tx) => [
      await stock.ajuster(tx, id, 5, v.u.id),
      await stock.ajuster(tx, id, 5, v.u.id),
    ]);
    expect(ecarts).toEqual([2, 0]);
    expect(await mouvements(id)).toHaveLength(2);
  });

  it('nomme l’article quand la variante n’a ni taille ni couleur', async () => {
    const v = await vendeuse();
    const f = await ficheSimple(v.entetes, 3);
    const id = f.variants[0]!.id;
    await base.prisma.variant.update({ where: { id }, data: { reservedQuantity: 1 } });
    await expect(
      base.prisma.$transaction((tx) => stock.ajuster(tx, id, 0, v.u.id)),
    ).rejects.toMatchObject({ code: 'VARIANTE_RESERVEE' });
  });
});
