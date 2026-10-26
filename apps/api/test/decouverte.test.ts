/**
 * Lot B (revue UX) — `GET /decouverte` : ce qui est montré, et ce qui ne l'est
 * pas. Contrat : packages/contracts/src/discovery.ts.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { category, discovery as contrat } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { categoriesDe } from '../src/modules/catalogue/decouverte.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutesCatalogue(f, db, new Limiteur(), stockageMemoire()),
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const parNom = (fr: string, parent: string | null) => {
  const p = parent ? category.CATEGORIES.find((c) => c.parentId === null && c.fr === parent) : null;
  const c = category.CATEGORIES.find((x) => x.fr === fr && x.parentId === (p ? p.id : null));
  if (!c) throw new Error(fr);
  return c.id;
};
const FEMME = parNom('Femme', null);
const ROBES = parNom('Robes', 'Femme');
const SACS = parNom('Sacs', 'Accessoires');
const ACCESSOIRES = parNom('Accessoires', null);

const ENCAISSE = { verificationStatus: 'verified', mobileMoneyMsisdn: '+261340000001' } as const;

async function uneBoutique(nom: string, extra: Record<string, unknown> = ENCAISSE) {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('dec') } });
  return base.prisma.shop.create({
    data: {
      userId: u.id,
      name: nom,
      slug: `${nom.toLowerCase()}-${crypto.randomUUID()}`,
      ...extra,
    },
  });
}

async function unArticle(
  shopId: string,
  o: {
    nom?: string;
    categorie?: string;
    statut?: 'online' | 'hidden' | 'draft';
    stock?: number;
    reserve?: number;
    publie?: string;
  } = {},
) {
  const a = await base.prisma.article.create({
    data: {
      shopId,
      universeKey: 'mode',
      name: o.nom ?? 'Robe',
      priceAriary: 50_000,
      ...(o.categorie ? { categoryId: o.categorie } : {}),
    },
  });
  const statut = o.statut ?? 'online';
  if (statut !== 'draft') {
    await base.proprietaire.query(
      `UPDATE article SET status = $2::article_status,
              published_at = COALESCE($3::timestamptz, now()) WHERE id = $1`,
      [a.id, statut, o.publie ?? null],
    );
  }
  await base.prisma.variant.create({
    data: { articleId: a.id, stockQuantity: o.stock ?? 2, reservedQuantity: o.reserve ?? 0 },
  });
  await base.prisma.articlePhoto.create({
    data: { shopId, articleId: a.id, position: 0, storageKey: `photos/${shopId}/${a.id}` },
  });
  return a;
}

const decouvrir = async (q = '') => {
  const r = await app.inject({ method: 'GET', url: `${contrat.PATHS.decouverte}${q}` });
  expect(r.statusCode).toBe(200);
  return contrat.DiscoverySchema.parse(r.json());
};

describe('GET /decouverte', () => {
  it('ne montre que ce qu’on peut acheter, chez une boutique qui peut encaisser', async () => {
    const vide = await decouvrir();
    expect(vide).toEqual({
      boutiques: [],
      categories: [],
      nouveautes: { elements: [], curseurSuivant: null },
    });

    const ok = await uneBoutique('Tiana');
    const robe = await unArticle(ok.id, { nom: 'Robe lin', categorie: ROBES });
    const sac = await unArticle(ok.id, { nom: 'Sac raphia', categorie: SACS });
    // Ce qui ne doit jamais apparaître :
    await unArticle(ok.id, { statut: 'hidden', categorie: ROBES });
    await unArticle(ok.id, { statut: 'draft', categorie: ROBES });
    await unArticle(ok.id, { stock: 1, reserve: 1, categorie: ROBES }); // épuisé
    const nonVerifiee = await uneBoutique('Brouillon', {});
    await unArticle(nonVerifiee.id, { categorie: ROBES });
    const gelee = await uneBoutique('Gelee', { ...ENCAISSE, salesFrozen: true });
    await unArticle(gelee.id, { categorie: ROBES });
    const sansNumero = await uneBoutique('SansNumero', { verificationStatus: 'verified' });
    await unArticle(sansNumero.id, { categorie: ROBES });

    const d = await decouvrir();
    expect(d.boutiques.map((b) => b.boutique.id)).toEqual([ok.id]);
    expect(d.boutiques[0]).toMatchObject({ articleCount: 2 });
    expect(d.boutiques[0]!.boutique.verifiee).toBe(true);
    expect(d.boutiques[0]!.covers).toHaveLength(2);
    expect(d.nouveautes.elements.map((a) => a.id).sort()).toEqual([robe.id, sac.id].sort());
    expect(d.nouveautes.elements[0]!.boutique.id).toBe(ok.id);
    // Remontées au premier niveau, dans l'ordre du référentiel.
    expect(d.categories).toEqual([
      { id: FEMME, fr: 'Femme', mg: 'Vehivavy', articleCount: 1 },
      { id: ACCESSOIRES, fr: 'Accessoires', mg: 'Kojakoja', articleCount: 1 },
    ]);
  });

  it('filtrée par catégorie : la catégorie et ses filles', async () => {
    const femme = await decouvrir(`?categorie=${FEMME}`);
    expect(femme.nouveautes.elements.map((a) => a.name)).toEqual(['Robe lin']);
    const robes = await decouvrir(`?categorie=${ROBES}`);
    expect(robes.nouveautes.elements.map((a) => a.name)).toEqual(['Robe lin']);
    expect(categoriesDe(FEMME)).toContain(ROBES);
    expect(categoriesDe(undefined)).toBeNull();
  });

  it('les plus récentes d’abord, page par page ; la page suivante ne relit que les nouveautés', async () => {
    const b = await uneBoutique('Rado');
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      const a = await unArticle(b.id, {
        nom: `T-shirt ${i}`,
        publie: `2030-01-0${i + 1}T10:00:00.000000Z`,
      });
      ids.push(a.id);
    }
    const p1 = await decouvrir('?taille=3');
    expect(p1.nouveautes.elements.map((a) => a.id)).toEqual([ids[4], ids[3], ids[2]]);
    expect(p1.boutiques[0]!.boutique.id).toBe(b.id);
    const curseur = encodeURIComponent(p1.nouveautes.curseurSuivant!);
    const p2 = await decouvrir(`?taille=3&curseur=${curseur}`);
    expect(p2.boutiques).toEqual([]);
    expect(p2.categories).toEqual([]);
    expect(p2.nouveautes.elements.map((a) => a.id).slice(0, 2)).toEqual([ids[1], ids[0]]);
  });

  it('une requête mal formée : 400 ; un curseur forgé : la première page', async () => {
    const r = await app.inject({ method: 'GET', url: `${contrat.PATHS.decouverte}?categorie=x` });
    expect(r.statusCode).toBe(400);
    const forge = await decouvrir('?curseur=nimporte');
    expect(forge.nouveautes.elements.length).toBeGreaterThan(0);
  });
});
