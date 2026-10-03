/**
 * Les dates écrites par Prisma sont justes, quel que soit le fuseau du serveur
 *
 * Le défaut trouvé en F0.7 : l'adaptateur PostgreSQL de Prisma écrit un
 * `DateTime` sans décalage horaire. Sur un serveur réglé sur
 * `Indian/Antananarivo` — le réglage naturel d'une machine installée à
 * Madagascar —, chaque date partait avec trois heures d'écart. Prisma la
 * relisait « juste » (même erreur à l'aller et au retour) : seul un autre
 * lecteur la voyait fausse. `creerClient` impose donc `TimeZone=UTC` à chaque
 * connexion ; ce test le prouve en réglant la base sur Antananarivo.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerClient } from '../src/plateforme/db.js';
import type { PrismaClient } from '../src/genere/prisma/client.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { creerUtilisateur, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let prisma: PrismaClient;

beforeAll(async () => {
  base = await demarrerBase();
  const p = base.proprietaire as unknown as {
    user: string;
    password: string;
    host: string;
    port: number;
    database: string;
  };
  // Le réglage de BASE, comme sur un serveur installé à Madagascar. Il ne
  // s'applique qu'aux connexions ouvertes après lui : d'où un client neuf.
  await base.proprietaire.query(
    `ALTER DATABASE "${p.database}" SET timezone TO 'Indian/Antananarivo'`,
  );
  prisma = creerClient(
    `postgresql://${encodeURIComponent(p.user)}:${encodeURIComponent(p.password)}@${p.host}:${p.port}/${p.database}`,
  );
});

afterAll(async () => {
  await prisma?.$disconnect();
  await base?.arreter();
});

describe('fuseau horaire des connexions Prisma', () => {
  it('la session Prisma est en UTC même si la base est réglée sur Antananarivo', async () => {
    const [ligne] = await prisma.$queryRaw<
      { tz: string }[]
    >`SELECT current_setting('TimeZone') AS tz`;
    expect(ligne!.tz).toBe('UTC');
  });

  it('une date écrite par Prisma se relit à l’identique par un autre client', async () => {
    const instant = new Date('2026-09-27T09:30:00.000Z');
    const u = await creerUtilisateur(prisma, unEmailNeuf('fuseau'));
    await prisma.user.update({ where: { id: u.id }, data: { emailVerifiedAt: instant } });
    const { rows } = await base.proprietaire.query<{ ms: string }>(
      `SELECT (extract(epoch FROM email_verified_at) * 1000)::bigint AS ms FROM app_user WHERE id = $1`,
      [u.id],
    );
    expect(Number(rows[0]!.ms)).toBe(instant.getTime());
  });
});
