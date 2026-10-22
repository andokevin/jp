/**
 * compte.test.ts — le service du compte : désactivation, suppression,
 * anonymisation (F0.11)
 *
 * Spec : `docs/specs/F0.11-suppression-compte.md` (§2 états, §3 blocages, §4
 * anonymisation table par table). PostgreSQL réel ; le service tourne sous le
 * rôle restreint `jp_app` (`base.prisma`) — c'est sous ce rôle que chaque
 * `DELETE` et chaque `UPDATE` de l'anonymisation doit passer.
 *
 * Les données de départ (commandes, boutiques, avis, écritures…) sont posées
 * en SQL brut avec le PROPRIÉTAIRE : le schéma Prisma a divergé de la base
 * sur plusieurs tables, et ces tests lisent ce que la base contient, pas ce
 * que Prisma veut bien renvoyer.
 *
 * L'horloge est injectée (`d.maintenant`, argument `maintenant` du balayage) :
 * trente jours ne se dorment pas.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { account } from '@jp/contracts';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { ouvrirUneSession } from './fixtures.js';
import { compte, SuppressionBloquee, ACTIONS_COMPTE } from '../src/modules/identite/compte.js';

let base: BaseDeTest;
let univers: string;

beforeAll(async () => {
  base = await demarrerBase();
  const { rows } = await base.proprietaire.query<{ key: string }>(
    `SELECT key FROM universe ORDER BY rank LIMIT 1`,
  );
  univers = rows[0]!.key;
});

afterAll(async () => {
  await base?.arreter();
});

const JOUR_MS = 24 * 3_600_000;
/** La date de la demande, fixe : tout le reste s'en déduit. */
const DEMANDE = new Date('2026-03-02T08:00:00.000Z');
const a = (jours: number) => new Date(DEMANDE.getTime() + jours * JOUR_MS);
const horlogeA = (date: Date) => ({ maintenant: () => date });

// ═══════════════════════════════════════════════════════════════════════════
// Fabriques — SQL brut, colonnes RÉELLES
// ═══════════════════════════════════════════════════════════════════════════

const sql = (texte: string, valeurs: unknown[] = []) => base.proprietaire.query(texte, valeurs);

async function utilisateur(
  options: { email?: string; status?: 'active' | 'suspended' } = {},
): Promise<{ id: string; email: string }> {
  const email = options.email ?? `cpt-${randomUUID()}@jp.test`;
  const { rows } = await sql(
    `INSERT INTO app_user (id, email, first_name, last_name, phone, photo_url, birth_date,
                           gender, password_fingerprint, status)
     VALUES (gen_random_uuid(), $1, 'Rasoa', 'Rakoto', '0341234567', 'https://img/p.jpg',
             '1995-04-12', 'female', 'empreinte-mdp', $2::user_status)
     RETURNING id`,
    [email, options.status ?? 'active'],
  );
  return { id: rows[0]!.id as string, email };
}

async function boutique(userId: string, followers = 0): Promise<string> {
  const { rows } = await sql(
    `INSERT INTO shop (id, user_id, name, slug, mobile_money_msisdn, followers_count, updated_at)
     VALUES (gen_random_uuid(), $1, 'Boutique', $2, '0340000000', $3, now()) RETURNING id`,
    [userId, `b-${randomUUID()}`, followers],
  );
  return rows[0]!.id as string;
}

async function variante(shopId: string): Promise<string> {
  const { rows: art } = await sql(
    `INSERT INTO article (id, shop_id, universe_key, name, price_ariary, updated_at)
     VALUES (gen_random_uuid(), $1, $2, 'Robe', 20000, now()) RETURNING id`,
    [shopId, univers],
  );
  const { rows } = await sql(
    `INSERT INTO variant (id, article_id, updated_at) VALUES (gen_random_uuid(), $1, now())
     RETURNING id`,
    [art[0]!.id],
  );
  return rows[0]!.id as string;
}

/** Une commande ; avec `shopId`, une ligne de cette boutique. */
async function commande(
  buyerId: string,
  status: string,
  options: { shopId?: string; addressId?: string } = {},
): Promise<string> {
  const { rows } = await sql(
    `INSERT INTO sales_order (id, numero, buyer_id, status, universe_key, subtotal, total,
                              address_id, updated_at)
     VALUES (gen_random_uuid(), $1, $2, $3::order_status, $4, 20000, 20000, $5, now())
     RETURNING id`,
    [`C-${randomUUID()}`, buyerId, status, univers, options.addressId ?? null],
  );
  const id = rows[0]!.id as string;
  if (options.shopId) {
    await sql(
      `INSERT INTO order_line (id, order_id, variant_id, shop_id, quantity, unit_price)
       VALUES (gen_random_uuid(), $1, $2, $3, 1, 20000)`,
      [id, await variante(options.shopId), options.shopId],
    );
  }
  return id;
}

async function lireCompte(id: string) {
  const { rows } = await sql(
    `SELECT id, email, first_name, last_name, phone, photo_url, birth_date, gender,
            password_fingerprint, status::text AS status, deactivated_at,
            deletion_requested_at, deleted_at
       FROM app_user WHERE id = $1`,
    [id],
  );
  return rows[0]!;
}

async function compter(table: string, where: string, valeurs: unknown[]): Promise<number> {
  const { rows } = await sql(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`, valeurs);
  return rows[0]!.n as number;
}

async function actionsAudit(userId: string): Promise<string[]> {
  const { rows } = await sql(
    `SELECT action FROM audit_log WHERE target_id = $1 ORDER BY occurred_at`,
    [userId],
  );
  return rows.map((r) => r.action as string);
}

/** Un compte dont la suppression a été demandée à `DEMANDE`, par le service. */
async function compteProgramme(options: { status?: 'active' | 'suspended' } = {}) {
  const u = await utilisateur(options);
  await compte.demanderSuppression(
    base.prisma,
    u.id,
    { confirmation: 'SUPPRIMER' },
    horlogeA(DEMANDE),
  );
  return u;
}

// ═══════════════════════════════════════════════════════════════════════════
// etat — ce que l'écran annonce (§5)
// ═══════════════════════════════════════════════════════════════════════════

describe('compte.etat', () => {
  it('compte actif neuf : active, sans date, conséquences à zéro, aucun blocage', async () => {
    const u = await utilisateur();
    const e = await compte.etat(base.prisma, u.id);
    expect(e).toEqual({
      statut: 'active',
      suppressionPrevueLe: null,
      suppressionReportee: false,
      consequences: { cagnotte: 0, commandesPassees: 0, avis: 0, boutique: false },
      blocages: [],
    });
    expect(account.AccountStatusResponseSchema.safeParse(e).success).toBe(true);
  });

  it('conséquences chiffrées : cagnotte réelle, commandes hors brouillon, avis, boutique', async () => {
    const u = await utilisateur();
    const vendeuse = await utilisateur();
    const s = await boutique(vendeuse.id);
    await boutique(u.id);
    await sql(`INSERT INTO wallet (user_id, balance) VALUES ($1, 4500)`, [u.id]);
    await commande(u.id, 'draft');
    const confirmee = await commande(u.id, 'confirmed', { shopId: s });
    await commande(u.id, 'cancelled');
    await sql(
      `INSERT INTO review (id, order_id, author_id, shop_id, note)
       VALUES (gen_random_uuid(), $1, $2, $3, 5)`,
      [confirmee, u.id, s],
    );

    const e = await compte.etat(base.prisma, u.id);
    // Le brouillon n'est pas une commande passée ; confirmée ET annulée le sont.
    expect(e.consequences).toEqual({
      cagnotte: 4500,
      commandesPassees: 2,
      avis: 1,
      boutique: true,
    });
    expect(e.blocages).toEqual([]);
  });

  it('une boutique supprimée ne compte pas', async () => {
    const u = await utilisateur();
    const s = await boutique(u.id);
    await sql(`UPDATE shop SET deleted_at = now() WHERE id = $1`, [s]);
    expect((await compte.etat(base.prisma, u.id)).consequences.boutique).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Désactiver / réactiver (§2)
// ═══════════════════════════════════════════════════════════════════════════

describe('compte.desactiver / reactiver', () => {
  it('désactiver : deactivated et daté ; journalisé', async () => {
    const u = await utilisateur();
    const e = await compte.desactiver(base.prisma, u.id, horlogeA(DEMANDE));
    expect(e.statut).toBe('deactivated');
    const l = await lireCompte(u.id);
    expect(l.status).toBe('deactivated');
    expect(l.deactivated_at).toEqual(DEMANDE);
    expect(l.deletion_requested_at).toBeNull();
    expect(await actionsAudit(u.id)).toEqual([ACTIONS_COMPTE.desactive]);
  });

  it('désactiver deux fois ne change rien : la date reste la première, un seul audit', async () => {
    const u = await utilisateur();
    await compte.desactiver(base.prisma, u.id, horlogeA(DEMANDE));
    const e = await compte.desactiver(base.prisma, u.id, horlogeA(a(5)));
    expect(e.statut).toBe('deactivated');
    expect((await lireCompte(u.id)).deactivated_at).toEqual(DEMANDE);
    expect(await actionsAudit(u.id)).toEqual([ACTIONS_COMPTE.desactive]);
  });

  it('réactiver : active, date effacée', async () => {
    const u = await utilisateur();
    await compte.desactiver(base.prisma, u.id, horlogeA(DEMANDE));
    const e = await compte.reactiver(base.prisma, u.id);
    expect(e.statut).toBe('active');
    const l = await lireCompte(u.id);
    expect(l.status).toBe('active');
    expect(l.deactivated_at).toBeNull();
    expect(await actionsAudit(u.id)).toEqual([ACTIONS_COMPTE.desactive, ACTIONS_COMPTE.reactive]);
  });

  it('réactiver un compte actif ne fait rien (pas d’audit)', async () => {
    const u = await utilisateur();
    expect((await compte.reactiver(base.prisma, u.id)).statut).toBe('active');
    expect(await actionsAudit(u.id)).toEqual([]);
  });

  it('compte suspendu : ni désactiver ni réactiver — COMPTE_SUSPENDU (403), rien ne bouge', async () => {
    const u = await utilisateur({ status: 'suspended' });
    await expect(compte.desactiver(base.prisma, u.id)).rejects.toMatchObject({
      code: 'COMPTE_SUSPENDU',
      statut: 403,
    });
    await expect(compte.reactiver(base.prisma, u.id)).rejects.toMatchObject({
      code: 'COMPTE_SUSPENDU',
      statut: 403,
    });
    expect((await lireCompte(u.id)).status).toBe('suspended');
  });

  it('compte inconnu : NON_AUTHENTIFIE (401) — une identité périmée, pas un cas métier', async () => {
    await expect(compte.etat(base.prisma, randomUUID())).rejects.toMatchObject({
      code: 'NON_AUTHENTIFIE',
      statut: 401,
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Demander la suppression (§1, §5)
// ═══════════════════════════════════════════════════════════════════════════

describe('compte.demanderSuppression — le mot de confirmation', () => {
  it.each(['supprimer', 'Supprimer  ', 'FAFAO', ' s u p p r i m e r '])(
    '« %s » accepté (casse ignorée, espaces retirés)',
    async (mot) => {
      const u = await utilisateur();
      const e = await compte.demanderSuppression(
        base.prisma,
        u.id,
        { confirmation: mot },
        horlogeA(DEMANDE),
      );
      expect(e.statut).toBe('deactivated');
    },
  );

  it.each(['SUPPRIME', '', 'DELETE', 'SUPPRIMERR'])(
    '« %s » refusé : CONFIRMATION_INVALIDE (400), compte intact',
    async (mot) => {
      const u = await utilisateur();
      await expect(
        compte.demanderSuppression(base.prisma, u.id, { confirmation: mot }),
      ).rejects.toMatchObject({ code: 'CONFIRMATION_INVALIDE', statut: 400 });
      const l = await lireCompte(u.id);
      expect(l.status).toBe('active');
      expect(l.deletion_requested_at).toBeNull();
    },
  );
});

describe('compte.demanderSuppression — programmation', () => {
  it('compte actif : deactivated, daté, échéance = demande + 30 jours, audit', async () => {
    const u = await utilisateur();
    const e = await compte.demanderSuppression(
      base.prisma,
      u.id,
      { confirmation: 'SUPPRIMER' },
      horlogeA(DEMANDE),
    );
    expect(e.statut).toBe('deactivated');
    expect(e.suppressionPrevueLe).toBe(a(account.DELETION_DELAY_DAYS).toISOString());
    expect(e.suppressionPrevueLe).toBe('2026-04-01T08:00:00.000Z');
    expect(e.suppressionReportee).toBe(false);
    const l = await lireCompte(u.id);
    expect(l.status).toBe('deactivated');
    expect(l.deactivated_at).toEqual(DEMANDE);
    expect(l.deletion_requested_at).toEqual(DEMANDE);
    expect(await actionsAudit(u.id)).toEqual([ACTIONS_COMPTE.suppressionDemandee]);
  });

  it('compte déjà désactivé : la date de désactivation reste la sienne', async () => {
    const u = await utilisateur();
    await compte.desactiver(base.prisma, u.id, horlogeA(a(-10)));
    await compte.demanderSuppression(
      base.prisma,
      u.id,
      { confirmation: 'FAFAO' },
      horlogeA(DEMANDE),
    );
    const l = await lireCompte(u.id);
    expect(l.deactivated_at).toEqual(a(-10));
    expect(l.deletion_requested_at).toEqual(DEMANDE);
  });

  it('seconde demande : même échéance, pas repoussée, un seul audit', async () => {
    const u = await compteProgramme();
    const e = await compte.demanderSuppression(
      base.prisma,
      u.id,
      { confirmation: 'SUPPRIMER' },
      horlogeA(a(10)),
    );
    expect(e.suppressionPrevueLe).toBe(a(30).toISOString());
    expect((await lireCompte(u.id)).deletion_requested_at).toEqual(DEMANDE);
    expect(await actionsAudit(u.id)).toEqual([ACTIONS_COMPTE.suppressionDemandee]);
  });

  it('compte suspendu : la demande est admise et la sanction reste', async () => {
    const u = await compteProgramme({ status: 'suspended' });
    const l = await lireCompte(u.id);
    expect(l.status).toBe('suspended');
    expect(l.deletion_requested_at).toEqual(DEMANDE);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Blocages (§3)
// ═══════════════════════════════════════════════════════════════════════════

async function blocagesDe(userId: string): Promise<account.Blocker[]> {
  try {
    await compte.demanderSuppression(base.prisma, userId, { confirmation: 'SUPPRIMER' });
  } catch (e) {
    if (e instanceof SuppressionBloquee) return e.blocages;
    throw e;
  }
  return [];
}

describe('compte.demanderSuppression — blocages', () => {
  it('une commande payée comme acheteuse : COMMANDE_EN_COURS_ACHAT, nombre 1, lien vers elle ; rien de programmé', async () => {
    const u = await utilisateur();
    const c = await commande(u.id, 'paid');
    const bloque = compte.demanderSuppression(base.prisma, u.id, { confirmation: 'SUPPRIMER' });
    await expect(bloque).rejects.toBeInstanceOf(SuppressionBloquee);
    expect(await blocagesDe(u.id)).toEqual([
      { code: 'COMMANDE_EN_COURS_ACHAT', nombre: 1, commandeId: c },
    ]);
    const l = await lireCompte(u.id);
    expect(l.status).toBe('active');
    expect(l.deletion_requested_at).toBeNull();
    // L'état montre le même blocage, sans avoir à tenter la suppression.
    expect((await compte.etat(base.prisma, u.id)).blocages).toEqual([
      { code: 'COMMANDE_EN_COURS_ACHAT', nombre: 1, commandeId: c },
    ]);
  });

  it('deux commandes en cours : nombre 2, commandeId null (le lien ouvre la liste)', async () => {
    const u = await utilisateur();
    await commande(u.id, 'paid');
    await commande(u.id, 'shipped');
    expect(await blocagesDe(u.id)).toEqual([
      { code: 'COMMANDE_EN_COURS_ACHAT', nombre: 2, commandeId: null },
    ]);
  });

  it.each(['paid', 'awaiting_threshold', 'preparing', 'shipped', 'delivered'])(
    'statut %s : bloquant',
    async (statut) => {
      const u = await utilisateur();
      await commande(u.id, statut);
      expect((await blocagesDe(u.id)).map((b) => b.code)).toEqual(['COMMANDE_EN_COURS_ACHAT']);
    },
  );

  it.each(['confirmed', 'cancelled', 'draft', 'refunded'])(
    'statut %s : pas bloquant',
    async (statut) => {
      const u = await utilisateur();
      await commande(u.id, statut);
      expect(await blocagesDe(u.id)).toEqual([]);
      expect((await lireCompte(u.id)).deletion_requested_at).not.toBeNull();
    },
  );

  it('une commande en cours qui contient une ligne de SA boutique : COMMANDE_EN_COURS_VENTE', async () => {
    const vendeuse = await utilisateur();
    const acheteuse = await utilisateur();
    const s = await boutique(vendeuse.id);
    await commande(acheteuse.id, 'shipped', { shopId: s });
    expect(await blocagesDe(vendeuse.id)).toEqual([
      { code: 'COMMANDE_EN_COURS_VENTE', nombre: 1, commandeId: null },
    ]);
  });

  it('l’acheteuse d’une commande de boutique n’est bloquée que pour l’achat, pas pour la vente', async () => {
    const vendeuse = await utilisateur();
    const acheteuse = await utilisateur();
    const s = await boutique(vendeuse.id);
    const c = await commande(acheteuse.id, 'preparing', { shopId: s });
    expect(await blocagesDe(acheteuse.id)).toEqual([
      { code: 'COMMANDE_EN_COURS_ACHAT', nombre: 1, commandeId: c },
    ]);
  });

  it('une commande de sa boutique déjà confirmée : pas bloquant', async () => {
    const vendeuse = await utilisateur();
    const acheteuse = await utilisateur();
    const s = await boutique(vendeuse.id);
    await commande(acheteuse.id, 'confirmed', { shopId: s });
    expect(await blocagesDe(vendeuse.id)).toEqual([]);
  });

  it('un signalement ouvert sur une commande confirmée n’est PAS un blocage (spec §3)', async () => {
    const u = await utilisateur();
    // F6.3 (D1) — un dossier vise une boutique.
    const s = await boutique((await utilisateur()).id);
    const c = await commande(u.id, 'confirmed', { shopId: s });
    await sql(
      `INSERT INTO order_dispute (id, order_id, opened_by_id, shop_id, reason, status, universe_key, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, 'damaged', 'open', $4, now())`,
      [c, u.id, s, univers],
    );
    expect(await blocagesDe(u.id)).toEqual([]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Annuler (§2)
// ═══════════════════════════════════════════════════════════════════════════

describe('compte.annulerSuppression', () => {
  it('dans les 30 jours : active, dates effacées, audit', async () => {
    const u = await compteProgramme();
    const e = await compte.annulerSuppression(base.prisma, u.id, horlogeA(a(29)));
    expect(e).toMatchObject({ statut: 'active', suppressionPrevueLe: null });
    const l = await lireCompte(u.id);
    expect(l.status).toBe('active');
    expect(l.deactivated_at).toBeNull();
    expect(l.deletion_requested_at).toBeNull();
    expect(await actionsAudit(u.id)).toEqual([
      ACTIONS_COMPTE.suppressionDemandee,
      ACTIONS_COMPTE.suppressionAnnulee,
    ]);
  });

  it('sans demande : SUPPRESSION_ABSENTE (404)', async () => {
    const u = await utilisateur();
    await expect(compte.annulerSuppression(base.prisma, u.id)).rejects.toMatchObject({
      code: 'SUPPRESSION_ABSENTE',
      statut: 404,
    });
  });

  it('compte suspendu avec demande : la date tombe, la suspension reste', async () => {
    const u = await compteProgramme({ status: 'suspended' });
    const e = await compte.annulerSuppression(base.prisma, u.id);
    expect(e).toMatchObject({ statut: 'suspended', suppressionPrevueLe: null });
    const l = await lireCompte(u.id);
    expect(l.status).toBe('suspended');
    expect(l.deletion_requested_at).toBeNull();
  });

  it('réactiver annule aussi la demande', async () => {
    const u = await compteProgramme();
    const e = await compte.reactiver(base.prisma, u.id);
    expect(e).toMatchObject({ statut: 'active', suppressionPrevueLe: null });
    const l = await lireCompte(u.id);
    expect(l.deletion_requested_at).toBeNull();
    expect(l.deactivated_at).toBeNull();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Le balayage — anonymiserEchus (§4)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Tout compte de la table dont l'échéance est passée est balayé, quel que soit
 * le test qui l'a créé. Chaque test du balayage part donc d'une table sans
 * autre demande en cours, pour que `anonymises` et `reportes` ne comptent que
 * les siens. (Effacer la date seule respecte les contraintes : un compte
 * désactivé sans demande est un état valide.)
 */
async function neutraliserLesAutresDemandes() {
  await sql(
    `UPDATE app_user SET deletion_requested_at = NULL WHERE deletion_requested_at IS NOT NULL`,
  );
}

describe('compte.anonymiserEchus — ce qui est vidé, ce qui est gardé', () => {
  beforeEach(neutraliserLesAutresDemandes);

  it('AVANT/APRÈS, table par table (§4)', async () => {
    // ── La personne, son monde ──────────────────────────────────────────────
    const u = await utilisateur();
    const vendeuse = await utilisateur(); // une boutique qu'elle suit, où elle a acheté
    const suivie = await boutique(vendeuse.id, 3);
    const vendeuseZero = await utilisateur(); // compteur déjà à 0 : jamais négatif
    const suivieZero = await boutique(vendeuseZero.id, 0);
    const abonnee = await utilisateur(); // quelqu'un qui LA suit
    const autreEmail = await utilisateur(); // un OTP d'une autre adresse ne part pas

    const saBoutique = await boutique(u.id, 1);
    const v = await variante(suivie);

    const session = await ouvrirUneSession(base.prisma, u.id);
    await sql(`INSERT INTO wallet (user_id, balance) VALUES ($1, 1200)`, [u.id]);
    await sql(
      `INSERT INTO external_identity (id, user_id, provider, external_subject)
       VALUES (gen_random_uuid(), $1, 'google', $2)`,
      [u.id, `g-${randomUUID()}`],
    );
    for (const email of [u.email, autreEmail.email]) {
      await sql(
        `INSERT INTO otp_code (id, email, code_hash, expires_at)
         VALUES (gen_random_uuid(), $1, 'h', now() + interval '5 minutes')`,
        [email],
      );
    }
    await sql(
      // F0.15 — l'ancienne adresse est gardée sur la demande.
      `INSERT INTO email_change_request (id, user_id, old_email, new_email, step, expires_at)
       VALUES (gen_random_uuid(), $1, $3, $2, 'old_verified', now() + interval '1 day')`,
      [u.id, `nouvelle-${randomUUID()}@jp.test`, `ancienne-${randomUUID()}@jp.test`],
    );
    // F0.5 — mesures et morphologie comprises : la ligne entière doit partir.
    await sql(
      `INSERT INTO buyer_profile (user_id, top_size, morphology, chest_cm, styles, updated_at)
       VALUES ($1, 'M', 'round', 92, ARRAY['wax'], now())`,
      [u.id],
    );
    await sql(
      `INSERT INTO notification_preference (user_id, type, channel) VALUES ($1, 'promo', 'push')`,
      [u.id],
    );
    await sql(`INSERT INTO stock_alert (variant_id, user_id) VALUES ($1, $2)`, [v, u.id]);
    const { rows: paniers } = await sql(
      `INSERT INTO cart (id, user_id, updated_at) VALUES (gen_random_uuid(), $1, now()) RETURNING id`,
      [u.id],
    );
    await sql(
      `INSERT INTO cart_line (id, cart_id, variant_id) VALUES (gen_random_uuid(), $1, $2)`,
      [paniers[0]!.id, v],
    );
    await sql(
      `INSERT INTO follow (follower_id, followed_id, type) VALUES ($1, $2, 'shop'), ($1, $3, 'shop'),
                                                               ($4, $1, 'shop')`,
      [u.id, vendeuse.id, vendeuseZero.id, abonnee.id],
    );
    await sql(
      `INSERT INTO customer_rank (id, shop_id, user_id) VALUES (gen_random_uuid(), $1, $2)`,
      [suivie, u.id],
    );
    await sql(`INSERT INTO customer_note (shop_id, user_id, text) VALUES ($1, $2, 'fidèle')`, [
      suivie,
      u.id,
    ]);
    await sql(
      `INSERT INTO club_membership (user_id, amount, free_shipping_threshold, due_at)
       VALUES ($1, 5000, 30000, now() + interval '30 days')`,
      [u.id],
    );
    const { rows: adresses } = await sql(
      `INSERT INTO address (id, user_id, label, neighborhood, landmarks, recipient_phone, updated_at)
       VALUES (gen_random_uuid(), $1, 'Maison', 'Ambatovory', 'près du marché', '0341111111', now())
       RETURNING id`,
      [u.id],
    );
    const adresse = adresses[0]!.id as string;
    // Une commande passée, close : elle référence l'adresse (RESTRICT).
    const c = await commande(u.id, 'confirmed', { shopId: suivie, addressId: adresse });
    await sql(`INSERT INTO invoice (id, order_id, number) VALUES (gen_random_uuid(), $1, $2)`, [
      c,
      `F-${randomUUID()}`,
    ]);
    await sql(
      `INSERT INTO review (id, order_id, author_id, shop_id, note, text)
       VALUES (gen_random_uuid(), $1, $2, $3, 4, 'belle robe')`,
      [c, u.id, suivie],
    );
    await sql(
      `INSERT INTO ledger_entry (id, type, amount, direction, account, holder_id)
       VALUES (gen_random_uuid(), 'cagnotte', 1200, 'credit', 'wallet', $1)`,
      [u.id],
    );
    const empreinte = (randomUUID() + randomUUID()).replace(/-/g, '');
    await sql(`INSERT INTO identity_fingerprint (fingerprint, user_id) VALUES ($1, $2)`, [
      empreinte,
      u.id,
    ]);
    await sql(
      `INSERT INTO verification_request (id, requester_id, state, declared_msisdn, declared_holder_name)
       VALUES (gen_random_uuid(), $1, 'accepted', '0340000000', 'RASOA Rakoto')`,
      [u.id],
    );
    // Le dossier refusé définitivement pour minorité : figé par déclencheur,
    // sauf pour ce seul geste (spec §9).
    await sql(
      `INSERT INTO verification_request (id, requester_id, state, decision_reason, final_refusal,
                                         declared_msisdn, declared_holder_name)
       VALUES (gen_random_uuid(), $1, 'rejected', 'MINEUR', true, '0349999999', 'RASOA R.')`,
      [u.id],
    );
    await sql(
      `INSERT INTO content (id, author_id, type, media_url, updated_at)
       VALUES (gen_random_uuid(), $1, 'clip', 'https://cdn/clip.mp4', now())`,
      [u.id],
    );
    await sql(
      `INSERT INTO audit_log (id, actor_id, action, target_type, target_id)
       VALUES (gen_random_uuid(), $1::uuid, 'test.trace', 'app_user', $1::text)`,
      [u.id],
    );

    // ── La demande, puis 31 jours ────────────────────────────────────────────
    await compte.demanderSuppression(
      base.prisma,
      u.id,
      { confirmation: 'SUPPRIMER' },
      horlogeA(DEMANDE),
    );
    const APRES = a(31);
    const r = await compte.anonymiserEchus(base.prisma, APRES);
    expect(r).toEqual({ anonymises: 1, reportes: 0 });

    // ── app_user : vide, supprimé ───────────────────────────────────────────
    expect(await lireCompte(u.id)).toEqual({
      id: u.id,
      email: `supprime+${u.id}@jp.invalid`,
      first_name: null,
      last_name: null,
      phone: null,
      photo_url: null,
      birth_date: null,
      gender: null,
      password_fingerprint: null,
      status: 'deleted',
      deactivated_at: null,
      deletion_requested_at: null,
      deleted_at: APRES,
    });

    // ── Supprimé ────────────────────────────────────────────────────────────
    expect(await compter('session', 'user_id = $1', [u.id])).toBe(0);
    expect(await compter('access_token', 'session_id = $1', [session.sessionId])).toBe(0);
    expect(await compter('external_identity', 'user_id = $1', [u.id])).toBe(0);
    expect(await compter('otp_code', 'email = $1', [u.email])).toBe(0);
    expect(await compter('otp_code', 'email = $1', [autreEmail.email])).toBe(1);
    expect(await compter('email_change_request', 'user_id = $1', [u.id])).toBe(0);
    expect(await compter('buyer_profile', 'user_id = $1', [u.id])).toBe(0);
    expect(await compter('notification_preference', 'user_id = $1', [u.id])).toBe(0);
    expect(await compter('stock_alert', 'user_id = $1', [u.id])).toBe(0);
    expect(await compter('cart', 'user_id = $1', [u.id])).toBe(0);
    expect(await compter('cart_line', 'cart_id = $1', [paniers[0]!.id])).toBe(0);
    expect(await compter('follow', 'follower_id = $1 OR followed_id = $1', [u.id])).toBe(0);
    expect(await compter('customer_rank', 'user_id = $1', [u.id])).toBe(0);
    expect(await compter('customer_note', 'user_id = $1', [u.id])).toBe(0);
    expect(await compter('club_membership', 'user_id = $1', [u.id])).toBe(0);

    // ── Compteurs d'abonnés : décrémentés, jamais négatifs ───────────────────
    const { rows: compteurs } = await sql(
      `SELECT id, followers_count FROM shop WHERE id = ANY($1::uuid[])`,
      [[suivie, suivieZero]],
    );
    const parId = new Map(compteurs.map((l) => [l.id as string, l.followers_count as number]));
    expect(parId.get(suivie)).toBe(2);
    expect(parId.get(suivieZero)).toBe(0);

    // ── Vidé, ligne gardée ──────────────────────────────────────────────────
    const { rows: adr } = await sql(
      `SELECT label, neighborhood, landmarks, recipient_phone, deleted_at FROM address WHERE id = $1`,
      [adresse],
    );
    expect(adr[0]).toEqual({
      label: '',
      neighborhood: '',
      landmarks: null,
      recipient_phone: null,
      deleted_at: APRES,
    });
    const { rows: shp } = await sql(
      `SELECT deleted_at, mobile_money_msisdn FROM shop WHERE id = $1`,
      [saBoutique],
    );
    expect(shp[0]).toEqual({ deleted_at: APRES, mobile_money_msisdn: null });
    const { rows: dossiers } = await sql(
      `SELECT state::text AS state, final_refusal, decision_reason, declared_msisdn,
              declared_holder_name
         FROM verification_request WHERE requester_id = $1 ORDER BY final_refusal`,
      [u.id],
    );
    expect(dossiers).toEqual([
      {
        state: 'accepted',
        final_refusal: false,
        decision_reason: null,
        declared_msisdn: null,
        declared_holder_name: null,
      },
      {
        state: 'rejected',
        final_refusal: true,
        decision_reason: 'MINEUR',
        declared_msisdn: null,
        declared_holder_name: null,
      },
    ]);
    const { rows: contenus } = await sql(`SELECT deleted_at FROM content WHERE author_id = $1`, [
      u.id,
    ]);
    expect(contenus).toEqual([{ deleted_at: APRES }]);

    // ── Gardé tel quel ──────────────────────────────────────────────────────
    expect(await compter('ledger_entry', 'holder_id = $1 AND amount = 1200', [u.id])).toBe(1);
    expect(await compter('invoice', 'order_id = $1', [c])).toBe(1);
    expect(
      await compter('sales_order', `id = $1 AND buyer_id = $2 AND status = 'confirmed'`, [c, u.id]),
    ).toBe(1);
    expect(await compter('order_line', 'order_id = $1', [c])).toBe(1);
    expect(
      await compter('review', `author_id = $1 AND text = 'belle robe' AND note = 4`, [u.id]),
    ).toBe(1);
    expect(
      await compter('identity_fingerprint', 'fingerprint = $1 AND user_id = $2', [empreinte, u.id]),
    ).toBe(1);
    expect(await compter('audit_log', `actor_id = $1 AND action = 'test.trace'`, [u.id])).toBe(1);
    expect(await actionsAudit(u.id)).toContain(ACTIONS_COMPTE.supprime);
  });

  it('suivre comme créatrice fait baisser le compteur de créatrice, pas celui de sa boutique', async () => {
    // Défaut trouvé par ce test, corrigé : le décrément ignorait `follow.type`.
    const u = await utilisateur();
    const creatrice = await utilisateur();
    const s = await boutique(creatrice.id, 5);
    await sql(
      `INSERT INTO creator_profile (id, user_id, public_name, slug, followers_count)
       VALUES (gen_random_uuid(), $1, 'Créatrice', $2, 7)`,
      [creatrice.id, `c-${crypto.randomUUID()}`],
    );
    await sql(`INSERT INTO follow (follower_id, followed_id, type) VALUES ($1, $2, 'creator')`, [
      u.id,
      creatrice.id,
    ]);
    await compte.demanderSuppression(
      base.prisma,
      u.id,
      { confirmation: 'SUPPRIMER' },
      horlogeA(DEMANDE),
    );
    await compte.anonymiserEchus(base.prisma, a(31));
    const shop = await sql(`SELECT followers_count FROM shop WHERE id = $1`, [s]);
    expect(shop.rows[0]!.followers_count).toBe(5);
    const cp = await sql(`SELECT followers_count FROM creator_profile WHERE user_id = $1`, [
      creatrice.id,
    ]);
    expect(cp.rows[0]!.followers_count).toBe(6);
  });
});

describe('compte.anonymiserEchus — quand, et quand pas', () => {
  beforeEach(neutraliserLesAutresDemandes);

  it('non échu (demande + 29 jours) : rien', async () => {
    const u = await compteProgramme();
    expect(await compte.anonymiserEchus(base.prisma, a(29))).toEqual({
      anonymises: 0,
      reportes: 0,
    });
    const l = await lireCompte(u.id);
    expect(l.status).toBe('deactivated');
    expect(l.email).toBe(u.email);
  });

  it('pile à l’échéance (demande + 30 jours) : anonymisé', async () => {
    const u = await compteProgramme();
    expect(await compte.anonymiserEchus(base.prisma, a(30))).toEqual({
      anonymises: 1,
      reportes: 0,
    });
    expect((await lireCompte(u.id)).status).toBe('deleted');
  });

  it('échu mais une commande en cours est apparue : reporté, rien d’anonymisé, et l’état le dit', async () => {
    const u = await compteProgramme();
    await commande(u.id, 'paid'); // née pendant les trente jours
    expect(await compte.anonymiserEchus(base.prisma, a(31))).toEqual({
      anonymises: 0,
      reportes: 1,
    });
    const l = await lireCompte(u.id);
    expect(l.status).toBe('deactivated');
    expect(l.email).toBe(u.email);
    expect(l.first_name).toBe('Rasoa');
    expect(l.deletion_requested_at).toEqual(DEMANDE); // reporté, pas annulé
    const e = await compte.etat(base.prisma, u.id, horlogeA(a(31)));
    expect(e.suppressionReportee).toBe(true);
    expect(e.blocages.map((b) => b.code)).toEqual(['COMMANDE_EN_COURS_ACHAT']);
    // Avant l'échéance, le même blocage n'est pas un report.
    expect((await compte.etat(base.prisma, u.id, horlogeA(a(10)))).suppressionReportee).toBe(false);
  });

  it('reporté puis la commande se confirme : le balayage suivant anonymise', async () => {
    const u = await compteProgramme();
    const c = await commande(u.id, 'delivered');
    expect((await compte.anonymiserEchus(base.prisma, a(31))).reportes).toBe(1);
    await sql(`UPDATE sales_order SET status = 'confirmed' WHERE id = $1`, [c]);
    expect(await compte.anonymiserEchus(base.prisma, a(32))).toEqual({
      anonymises: 1,
      reportes: 0,
    });
    expect((await lireCompte(u.id)).status).toBe('deleted');
  });

  it('annulé entre-temps : rien', async () => {
    const u = await compteProgramme();
    await compte.annulerSuppression(base.prisma, u.id);
    expect(await compte.anonymiserEchus(base.prisma, a(31))).toEqual({
      anonymises: 0,
      reportes: 0,
    });
    expect((await lireCompte(u.id)).status).toBe('active');
  });

  it('rejouer le balayage après anonymisation : 0 (idempotent), un seul audit compte.supprime', async () => {
    const u = await compteProgramme();
    expect((await compte.anonymiserEchus(base.prisma, a(31))).anonymises).toBe(1);
    expect(await compte.anonymiserEchus(base.prisma, a(31))).toEqual({
      anonymises: 0,
      reportes: 0,
    });
    expect(await compte.anonymiserEchus(base.prisma, a(60))).toEqual({
      anonymises: 0,
      reportes: 0,
    });
    expect((await actionsAudit(u.id)).filter((x) => x === ACTIONS_COMPTE.supprime)).toHaveLength(1);
  });

  it('un compte suspendu programmé est anonymisé à l’échéance', async () => {
    const u = await compteProgramme({ status: 'suspended' });
    expect((await compte.anonymiserEchus(base.prisma, a(31))).anonymises).toBe(1);
    expect((await lireCompte(u.id)).status).toBe('deleted');
  });

  it('un compte en échec n’empêche pas le suivant, et reste intact (pas à moitié anonymisé)', async () => {
    // Provoquer l'échec : un contenu publié SANS article, posé en contournant
    // les déclencheurs (superutilisateur, `session_replication_role = replica`).
    // L'`UPDATE content SET deleted_at` de l'anonymisation refait passer le
    // déclencheur différé `contenu_doit_avoir_article`, qui lève au COMMIT :
    // toute la transaction de CE compte est annulée.
    const enEchec = await utilisateur();
    const session = await ouvrirUneSession(base.prisma, enEchec.id);
    await sql(`SET session_replication_role = replica`);
    try {
      await sql(
        `INSERT INTO content (id, author_id, type, media_url, status, published_at, updated_at)
         VALUES (gen_random_uuid(), $1, 'clip', 'https://cdn/x.mp4', 'published', now(), now())`,
        [enEchec.id],
      );
    } finally {
      await sql(`SET session_replication_role = DEFAULT`);
    }
    await compte.demanderSuppression(
      base.prisma,
      enEchec.id,
      { confirmation: 'SUPPRIMER' },
      horlogeA(a(-1)), // le plus ancien : traité en premier
    );
    const suivant = await compteProgramme();

    expect(await compte.anonymiserEchus(base.prisma, a(31))).toEqual({
      anonymises: 1,
      reportes: 0,
    });
    const l = await lireCompte(enEchec.id);
    expect(l.status).toBe('deactivated');
    expect(l.email).toBe(enEchec.email);
    expect(l.deletion_requested_at).toEqual(a(-1)); // re-tenté au prochain balayage
    // Les suppressions antérieures au déclencheur ont été annulées avec le reste.
    expect(await compter('session', 'id = $1', [session.sessionId])).toBe(1);
    expect((await lireCompte(suivant.id)).status).toBe('deleted');
  });
});

describe('compte.anonymiserEchus — l’adresse redevient disponible (§4)', () => {
  beforeEach(neutraliserLesAutresDemandes);

  it('après anonymisation, une nouvelle inscription avec la même adresse réussit (sous jp_app)', async () => {
    const u = await compteProgramme();
    await compte.anonymiserEchus(base.prisma, a(31));
    const { rows } = await base.appli.query<{ id: string }>(
      `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`,
      [u.email],
    );
    expect(rows[0]!.id).not.toBe(u.id);
    // Et c'est bien un compte neuf, sans lien avec l'ancien.
    expect((await compte.etat(base.prisma, rows[0]!.id)).statut).toBe('active');
  });
});

describe('compte.anonymiserEchus — la pagination', () => {
  beforeEach(neutraliserLesAutresDemandes);

  it('cent comptes reportés en tête ne cachent pas un compte échu qui les suit', async () => {
    // Avec un simple LIMIT 100, les cent plus anciens (bloqués par une
    // commande en cours) occuperaient la page à chaque nuit, pour toujours.
    for (let i = 0; i < 101; i += 1) {
      const bloque = await compteProgramme();
      await commande(bloque.id, 'paid');
    }
    const libre = await compteProgramme();
    await sql(
      `UPDATE app_user SET deletion_requested_at = deletion_requested_at + interval '1 second' WHERE id = $1`,
      [libre.id],
    );
    const r = await compte.anonymiserEchus(base.prisma, a(31));
    expect(r).toEqual({ anonymises: 1, reportes: 101 });
    expect((await lireCompte(libre.id)).status).toBe('deleted');
  }, 60_000);
});
