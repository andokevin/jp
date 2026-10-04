/**
 * F0.12 — /moi/blocages et la façade `blocages`.
 *
 * Spec : docs/specs/F0.12-blocage.md RB-1 à RB-7, D1 à D3.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { block } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { enregistrerRoutes } from '../src/modules/identite/routes.js';
import { blocages } from '../src/modules/identite/index.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { creerUtilisateur, enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (fastify, db) => enregistrerRoutes(fastify, db),
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

async function personne(prenom: string | null = null) {
  const u = await base.prisma.user.create({
    data: { email: unEmailNeuf('blocage'), firstName: prenom },
  });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { id: u.id, entetes: enTeteBearer(s.jetonAcces) };
}

/** Anonymise comme F0.11 : la base refuse un « supprimé » qui garde son nom. */
async function supprimer(id: string) {
  await base.prisma.user.update({
    where: { id },
    data: {
      status: 'deleted',
      email: `supprime+${crypto.randomUUID()}@jp.invalid`,
      firstName: null,
      deletedAt: new Date(),
    },
  });
}

const bloquer = (entetes: Record<string, string>, userId: string) =>
  app.inject({ method: 'PUT', url: block.blockPath(userId), headers: entetes });
const debloquer = (entetes: Record<string, string>, userId: string) =>
  app.inject({ method: 'DELETE', url: block.blockPath(userId), headers: entetes });
const lister = (entetes: Record<string, string>, query = '') =>
  app.inject({ method: 'GET', url: `${block.PATHS.blocages}${query}`, headers: entetes });

describe('PUT /moi/blocages/:userId', () => {
  it('bloque, et rend la paire datée', async () => {
    const [a, b] = [await personne(), await personne()];
    const r = await bloquer(a.entetes, b.id);
    expect(r.statusCode).toBe(200);
    const corps = block.BlockResponseSchema.parse(r.json());
    expect(corps.userId).toBe(b.id);
  });

  it('RB-6 — bloquer deux fois rend le MÊME blocage, pas redaté', async () => {
    const [a, b] = [await personne(), await personne()];
    const premier = block.BlockResponseSchema.parse((await bloquer(a.entetes, b.id)).json());
    await new Promise((r) => setTimeout(r, 5));
    const second = await bloquer(a.entetes, b.id);
    expect(second.statusCode).toBe(200);
    expect(second.json()).toEqual(premier);
  });

  it('RB-5 — soi-même : 400', async () => {
    const a = await personne();
    const r = await bloquer(a.entetes, a.id);
    expect(r.statusCode).toBe(400);
  });

  it('RB-5 — un compte inexistant ou supprimé : le même 404', async () => {
    const a = await personne();
    const supprime = await creerUtilisateur(base.prisma, unEmailNeuf('suppr'));
    await supprimer(supprime.id);
    const inexistant = await bloquer(a.entetes, crypto.randomUUID());
    const disparu = await bloquer(a.entetes, supprime.id);
    expect(inexistant.statusCode).toBe(404);
    expect(disparu.statusCode).toBe(404);
    expect(disparu.json().code).toBe(inexistant.json().code);
  });

  it('RB-5 — soi-même en MAJUSCULES : 400 aussi, et une cible rendue en minuscules', async () => {
    const [a, b] = [await personne(), await personne()];
    expect((await bloquer(a.entetes, a.id.toUpperCase())).statusCode).toBe(400);
    const r = await bloquer(a.entetes, b.id.toUpperCase());
    expect(r.json()).toMatchObject({ userId: b.id });
  });

  it('un identifiant mal formé : 400', async () => {
    const a = await personne();
    const r = await bloquer(a.entetes, 'pas-un-uuid');
    expect(r.statusCode).toBe(400);
  });

  it('sans session : 401, par la liste blanche', async () => {
    const b = await personne();
    const r = await bloquer({}, b.id);
    expect(r.statusCode).toBe(401);
  });
});

describe('DELETE /moi/blocages/:userId', () => {
  it('débloque ; débloquer ce qui ne l’est pas rend aussi 204 (RB-6)', async () => {
    const [a, b] = [await personne(), await personne()];
    await bloquer(a.entetes, b.id);
    expect((await debloquer(a.entetes, b.id)).statusCode).toBe(204);
    expect((await debloquer(a.entetes, b.id)).statusCode).toBe(204);
    expect(await blocages.relation(base.prisma, a.id, b.id)).toBe(false);
  });

  it('on ne retire que SES blocages : B ne défait pas le blocage posé par A', async () => {
    const [a, b] = [await personne(), await personne()];
    await bloquer(a.entetes, b.id);
    expect((await debloquer(b.entetes, a.id)).statusCode).toBe(204);
    expect(await blocages.relation(base.prisma, a.id, b.id)).toBe(true);
  });
});

describe('GET /moi/blocages', () => {
  it('RB-4 — ne liste que les blocages posés, jamais ceux subis', async () => {
    const [a, b, c] = [await personne('Hanta'), await personne('Rivo'), await personne('Soa')];
    await bloquer(a.entetes, b.id);
    await bloquer(c.entetes, a.id);
    const page = block.BlockListSchema.parse((await lister(a.entetes)).json());
    expect(page.elements.map((e) => e.userId)).toEqual([b.id]);
    expect(page.elements[0]).toMatchObject({ firstName: 'Rivo', deleted: false });
  });

  it('du plus récent au plus ancien, paginé sans doublon ni trou', async () => {
    const a = await personne();
    const cibles: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const c = await personne(`P${i}`);
      cibles.push(c.id);
      await bloquer(a.entetes, c.id);
    }
    const vus: string[] = [];
    let curseur: string | null = null;
    do {
      const q: string = `?taille=2${curseur ? `&curseur=${encodeURIComponent(curseur)}` : ''}`;
      const page = block.BlockListSchema.parse((await lister(a.entetes, q)).json());
      expect(page.elements.length).toBeLessThanOrEqual(2);
      vus.push(...page.elements.map((e) => e.userId));
      curseur = page.curseurSuivant;
    } while (curseur);
    expect(vus).toEqual([...cibles].reverse());
  });

  it('deux blocages à la même milliseconde : départagés par l’identifiant, aucun sauté', async () => {
    const a = await personne();
    const meme = new Date('2026-10-01T10:00:00.123Z');
    const cibles = [await personne(), await personne(), await personne()];
    for (const c of cibles) {
      await base.prisma.userBlock.create({
        data: { blockerId: a.id, blockedId: c.id, createdAt: meme },
      });
    }
    const vus: string[] = [];
    let curseur: string | null = null;
    do {
      const q: string = `?taille=1${curseur ? `&curseur=${encodeURIComponent(curseur)}` : ''}`;
      const page = block.BlockListSchema.parse((await lister(a.entetes, q)).json());
      vus.push(...page.elements.map((e) => e.userId));
      curseur = page.curseurSuivant;
    } while (curseur);
    expect(vus).toEqual(
      cibles
        .map((c) => c.id)
        .sort()
        .reverse(),
    );
  });

  it('D3 — la colonne est à la milliseconde : now() n’y laisse pas de microsecondes', async () => {
    const [a, b] = [await personne(), await personne()];
    await base.appli.query(`INSERT INTO user_block (blocker_id, blocked_id) VALUES ($1, $2)`, [
      a.id,
      b.id,
    ]);
    const { rows } = await base.appli.query<{ us: string }>(
      `SELECT extract(microseconds FROM created_at)::bigint % 1000 AS us FROM user_block WHERE blocker_id = $1`,
      [a.id],
    );
    expect(rows[0]!.us).toBe('0');
  });

  it('RB-7 — un compte supprimé depuis reste listé, sans prénom', async () => {
    const [a, b] = [await personne(), await personne('Tiana')];
    await bloquer(a.entetes, b.id);
    await supprimer(b.id);
    const page = block.BlockListSchema.parse((await lister(a.entetes)).json());
    expect(page.elements[0]).toMatchObject({ userId: b.id, firstName: null, deleted: true });
  });

  it('un curseur trafiqué rend la première page', async () => {
    const [a, b] = [await personne(), await personne()];
    await bloquer(a.entetes, b.id);
    const r = await lister(a.entetes, '?curseur=nimportequoi');
    expect(r.statusCode).toBe(200);
    expect(block.BlockListSchema.parse(r.json()).elements).toHaveLength(1);
  });

  it('une taille hors bornes : 400', async () => {
    const a = await personne();
    expect((await lister(a.entetes, '?taille=500')).statusCode).toBe(400);
  });
});

describe('la façade — RB-1, D2', () => {
  it('relation : vraie dans les deux sens, fausse pour soi-même', async () => {
    const [a, b, c] = [await personne(), await personne(), await personne()];
    await bloquer(a.entetes, b.id);
    expect(await blocages.relation(base.prisma, a.id, b.id)).toBe(true);
    expect(await blocages.relation(base.prisma, b.id, a.id)).toBe(true);
    expect(await blocages.relation(base.prisma, a.id, c.id)).toBe(false);
    expect(await blocages.relation(base.prisma, a.id, a.id)).toBe(false);
  });

  it('exclus : les bloqués PAR moi et ceux qui M’ont bloqué', async () => {
    const [a, b, c, d] = [await personne(), await personne(), await personne(), await personne()];
    await bloquer(a.entetes, b.id);
    await bloquer(c.entetes, a.id);
    const ex = await blocages.exclus(base.prisma, a.id);
    expect([...ex].sort()).toEqual([b.id, c.id].sort());
    expect(ex.has(d.id)).toBe(false);
  });
});

describe('RB-2 — un blocage n’arrête pas le commerce', () => {
  it('aucun module commercial n’interroge les blocages', () => {
    const modules = fileURLToPath(new URL('../src/modules/', import.meta.url));
    for (const m of ['commande', 'paiement', 'sequestre', 'livraison', 'litige']) {
      for (const f of readdirSync(join(modules, m))) {
        const source = readFileSync(join(modules, m, f), 'utf8');
        expect(source, `${m}/${f}`).not.toMatch(/blocages|userBlock|user_block/);
      }
    }
  });
});
