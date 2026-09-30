/** F3.3 — ce que la base garantit du carnet d'adresses (RD-1, D4) */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

const CHECK = { code: '23514' };

async function inserer(o: {
  label?: string;
  neighborhood?: string;
  landmarks?: string | null;
  phone?: string | null;
}) {
  const u = await base.prisma.user.create({ data: { email: `ad-${crypto.randomUUID()}@jp.mg` } });
  return base.appli.query(
    `INSERT INTO address (id, user_id, label, neighborhood, landmarks, recipient_phone, updated_at)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, now())`,
    [
      u.id,
      o.label ?? 'Maison',
      o.neighborhood ?? 'Analamahitsy',
      o.landmarks ?? null,
      o.phone ?? null,
    ],
  );
}

describe('F3.3 — la forme d’une adresse', () => {
  it('une adresse ordinaire passe ; le schéma Prisma lit bien les colonnes', async () => {
    await inserer({ landmarks: 'Près de l’épicerie Tsara', phone: '0341234567' });
    const u = await base.prisma.user.create({ data: { email: `ad-${crypto.randomUUID()}@jp.mg` } });
    const a = await base.prisma.address.create({
      data: { userId: u.id, libelle: 'Travail', quartier: 'Ivandry', reperes: 'Portail bleu' },
    });
    expect(a).toMatchObject({ libelle: 'Travail', quartier: 'Ivandry', reperes: 'Portail bleu' });
  });

  it.each([
    ['libellé vide', { label: '' }],
    ['libellé de 31 caractères', { label: 'x'.repeat(31) }],
    ['quartier d’une lettre', { neighborhood: 'A' }],
    ['repères de 301 caractères', { landmarks: 'é'.repeat(301) }],
    ['numéro international non normalisé', { phone: '+261341234567' }],
    ['numéro fixe', { phone: '0201234567' }],
  ])('%s : refusé', async (_quoi, o) => {
    await expect(inserer(o)).rejects.toMatchObject(CHECK);
  });

  it('l’anonymisation (F0.11) vide une adresse supprimée ; une vivante vide reste refusée', async () => {
    const u = await base.prisma.user.create({ data: { email: `ad-${crypto.randomUUID()}@jp.mg` } });
    const vider = (supprimee: boolean) =>
      base.appli.query(
        `INSERT INTO address (id, user_id, label, neighborhood, updated_at, deleted_at)
         VALUES (gen_random_uuid(), $1, '', '', now(), $2)`,
        [u.id, supprimee ? new Date() : null],
      );
    await expect(vider(true)).resolves.toBeDefined();
    await expect(vider(false)).rejects.toMatchObject(CHECK);
  });

  it('l’index du carnet, partiel sur les vivantes', async () => {
    const { rows } = await base.proprietaire.query<{ indexdef: string }>(
      `SELECT indexdef FROM pg_indexes WHERE indexname = 'address_carnet_idx'`,
    );
    expect(rows[0]?.indexdef).toMatch(/deleted_at IS NULL/);
  });

  it('revue — jp_app ne peut pas effacer une adresse (RD-3, suppression douce)', async () => {
    await expect(base.appli.query(`DELETE FROM address WHERE false`)).rejects.toMatchObject({
      code: '42501',
    });
  });
});
