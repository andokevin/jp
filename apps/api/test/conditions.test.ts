/**
 * F13.7 — les conditions acceptées à la connexion, et les durées de
 * conservation appliquées (docs/specs/F13.7-conditions.md §5).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { legal } from '@jp/contracts';
import { service as identite } from '../src/modules/identite/service.js';
import { service as exploitation } from '../src/modules/exploitation/index.js';
import { ACTIONS } from '../src/plateforme/audit.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { poserOtp, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

const JOUR_MS = 86_400_000;

async function seConnecter(email: string, termsVersion?: string) {
  await poserOtp(base.prisma, email, '123456');
  return identite.verifierCode(base.prisma, {
    email,
    code: '123456',
    language: 'fr',
    ...(termsVersion ? { termsVersion } : {}),
  });
}

const lire = (id: string) =>
  base.prisma.user.findUniqueOrThrow({
    where: { id },
    select: { termsVersion: true, termsAcceptedAt: true },
  });

const acceptations = (id: string) =>
  base.prisma.auditLog.count({ where: { targetId: id, action: ACTIONS.conditionsAcceptees } });

describe('F13.7 — les conditions acceptées à la connexion (RC-1, RC-2)', () => {
  it('la version en vigueur : enregistrée et datée, une seule trace au journal même reconnectée', async () => {
    const email = unEmailNeuf('cgu');
    const s = await seConnecter(email, legal.LEGAL_VERSION);
    const u = await lire(s.user.id);
    expect(u.termsVersion).toBe(legal.LEGAL_VERSION);
    expect(u.termsAcceptedAt).toBeInstanceOf(Date);
    await seConnecter(email, legal.LEGAL_VERSION);
    expect(await acceptations(s.user.id)).toBe(1);
    expect((await lire(s.user.id)).termsAcceptedAt).toEqual(u.termsAcceptedAt);
  });

  it('une version périmée ou absente : rien d’enregistré', async () => {
    const a = await seConnecter(unEmailNeuf('cgu-vieille'), '2020-01-01');
    const b = await seConnecter(unEmailNeuf('cgu-sans'));
    for (const id of [a.user.id, b.user.id]) {
      expect(await lire(id)).toEqual({ termsVersion: null, termsAcceptedAt: null });
      expect(await acceptations(id)).toBe(0);
    }
  });

  it('la base refuse une version sans date', async () => {
    const s = await seConnecter(unEmailNeuf('cgu-check'));
    await expect(
      base.proprietaire.query(`UPDATE app_user SET terms_version = 'x' WHERE id = $1`, [s.user.id]),
    ).rejects.toThrow(/app_user_conditions_completes/);
  });
});

describe('F13.7 — les durées annoncées sont appliquées (RC-4)', () => {
  it('au-delà de sa durée, effacé ; en deçà, gardé ; les commandes jamais', async () => {
    const maintenant = new Date();
    const il_y_a = (jours: number) => new Date(maintenant.getTime() - jours * JOUR_MS);
    const u = await base.prisma.user.create({ data: { email: unEmailNeuf('purge') } });

    const code = (createdAt: Date) =>
      base.prisma.otpCode.create({
        data: { email: u.email, codeHash: 'x', expiresAt: createdAt, createdAt },
      });
    const vieuxCode = await code(il_y_a(2));
    const codeFrais = await code(new Date(maintenant.getTime() - 3_600_000));

    const notif = (createdAt: Date) =>
      base.prisma.notification.create({
        data: {
          recipientId: u.id,
          type: 'test',
          channel: 'in_app',
          title: 't',
          body: 'b',
          createdAt,
        },
      });
    const vieilleNotif = await notif(il_y_a(181));
    const notifFraiche = await notif(il_y_a(179));

    const usage = (horodatage: Date) =>
      base.prisma.usageEvent.create({ data: { nom: 'test', userId: u.id, horodatage } });
    const vieilUsage = await usage(il_y_a(91));
    const usageFrais = await usage(il_y_a(89));

    const commande = await base.prisma.salesOrder.create({
      data: {
        numero: `P-${crypto.randomUUID()}`,
        buyerId: u.id,
        universeKey: 'mode',
        subtotal: 1_000,
        total: 1_000,
        createdAt: il_y_a(4_000),
      },
    });

    const bilan = await exploitation.retention.purger(base.prisma, maintenant);
    expect(bilan.codes).toBeGreaterThanOrEqual(1);

    expect(await base.prisma.otpCode.findUnique({ where: { id: vieuxCode.id } })).toBeNull();
    expect(await base.prisma.otpCode.findUnique({ where: { id: codeFrais.id } })).not.toBeNull();
    expect(
      await base.prisma.notification.findUnique({ where: { id: vieilleNotif.id } }),
    ).toBeNull();
    expect(
      await base.prisma.notification.findUnique({ where: { id: notifFraiche.id } }),
    ).not.toBeNull();
    expect(await base.prisma.usageEvent.findUnique({ where: { id: vieilUsage.id } })).toBeNull();
    expect(
      await base.prisma.usageEvent.findUnique({ where: { id: usageFrais.id } }),
    ).not.toBeNull();
    // Obligation comptable : une commande de onze ans reste.
    expect(await base.prisma.salesOrder.findUnique({ where: { id: commande.id } })).not.toBeNull();

    // Rejouée : rien de plus.
    const encore = await exploitation.retention.purger(base.prisma, maintenant);
    expect(encore).toEqual({ codes: 0, notifications: 0, usage: 0 });
  });

  it('usage_event reste en ajout seul : l’application n’efface pas, la fonction ne touche pas au récent', async () => {
    const e = await base.prisma.usageEvent.create({ data: { nom: 'recent' } });
    await expect(base.appli.query('DELETE FROM usage_event WHERE id = $1', [e.id])).rejects.toThrow(
      /permission denied/,
    );
    // Une limite dans le futur ne passe pas le plancher des 90 jours.
    await base.appli.query('SELECT purger_usage_event($1)', [new Date(Date.now() + 86_400_000)]);
    expect(await base.prisma.usageEvent.findUnique({ where: { id: e.id } })).not.toBeNull();
  });

  it('chaque durée annoncée en jours est une catégorie purgée', () => {
    const purgees = legal.RETENTION.filter((r) => r.jours !== null).map((r) => r.cle);
    expect(purgees).toEqual(['codes', 'notifications', 'usage']);
  });
});
