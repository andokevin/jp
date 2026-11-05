/**
 * Stock — le moteur de réservation (F1.10, RR-1 à RR-9, D2)
 *
 * Spec : docs/specs/F1.10-reservation.md. **Le seul endroit** qui écrit
 * `variant.reserved_quantity`. Chaque chemin prend d'abord le verrou de la
 * variante (`FOR UPDATE`), puis lit le disponible : RB1 se joue ici.
 *
 * **Ordre des verrous, partout le même : la variante, puis ses
 * réservations** — `suspendre` et `reprendre` compris (revue : un paiement
 * qui suspend puis consomme s'interbloquait avec l'expiration).
 */
import type { reservation as contrat } from '@jp/contracts';
import { translate, type Language } from '@jp/i18n';
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { encaissementOuvertSql } from '../identite/index.js';
import { ERREURS } from './erreurs.js';

/** Qui réserve : un compte, ou une session invitée (F0.10). Jamais les deux. */
export type Porteur =
  | { readonly userId: string; readonly guestSessionId?: undefined }
  | { readonly guestSessionId: string; readonly userId?: undefined };

export type Issue = 'creee' | 'enFile' | 'existante';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Revue — une pointe de demandes sur la dernière pièce fait la queue sur un
 * seul verrou : plus de marge que les défauts de Prisma (2 s, 5 s). Au-delà,
 * `P2028`, rendu 503 « réessayez » par la route.
 */
const OPTIONS_TX = { maxWait: 10_000, timeout: 15_000 } as const;

// ── Réglages ──────────────────────────────────────────────────────────────

/** Les durées (RR-3) et les plafonds (revue), repli si le réglage manque. */
const DEFAUTS_S = {
  duree_reservation_catalogue_s: 1800,
  duree_reservation_direct_s: 600,
  // F4.1 (D4) — un lien Papi vit une heure : le plafond le couvre, plus 5 min.
  duree_max_suspension_s: 3900,
  duree_max_file_s: 7200,
} as const;
type Reglage = keyof typeof DEFAUTS_S;

/** Lus AVANT le verrou (revue) : rien d'inutile pendant qu'une pièce est tenue. */
async function reglages(db: Prisma.TransactionClient | PrismaClient) {
  const lignes = await db.setting.findMany({
    where: { cle: { in: Object.keys(DEFAUTS_S) } },
    select: { cle: true, valeur: true },
  });
  const lu = new Map(lignes.map((l) => [l.cle, Number(l.valeur)]));
  const val = (k: Reglage) => {
    const n = lu.get(k);
    return n !== undefined && Number.isInteger(n) && n > 0 ? n : DEFAUTS_S[k];
  };
  return {
    duree: (o: contrat.ReservationOrigin) => val(`duree_reservation_${o}_s`),
    suspensionMaxS: val('duree_max_suspension_s'),
    fileMaxS: val('duree_max_file_s'),
  };
}
type Reglages = Awaited<ReturnType<typeof reglages>>;

// ── Lectures sous verrou ────────────────────────────────────────────────────

interface Variante {
  readonly id: string;
  readonly stock: number;
  readonly reserve: number;
  readonly vendable: boolean;
  /** F1.15 (RA-2) — l'achat depuis la fiche est actif pour l'article. */
  readonly achat_fiche: boolean;
  /** F1.15 (RA-3) — la boutique peut encaisser : vérifiée, mobile money enregistré. */
  readonly encaisse: boolean;
  readonly article: string;
  /** F3.10 — l'identifiant de l'article : la notification mène à sa fiche. */
  readonly article_id: string;
  readonly shop_id: string;
}

/**
 * Verrouille la variante et dit si elle se vend (RR-11) : active, d'un
 * article en ligne et vivant, d'une boutique vivante et non gelée. `null`
 * si elle n'existe pas.
 */
async function verrouiller(
  tx: Prisma.TransactionClient,
  variantId: string,
): Promise<Variante | null> {
  const [v] = await tx.$queryRaw<Variante[]>`
    SELECT v.id, v.stock_quantity AS stock, v.reserved_quantity AS reserve,
           a.name AS article, a.id AS article_id, a.shop_id,
           (v.archived_at IS NULL AND a.status = 'online' AND a.deleted_at IS NULL
            AND s.deleted_at IS NULL AND NOT s.sales_frozen) AS vendable,
           a.direct_purchase_enabled AS achat_fiche,
           ${encaissementOuvertSql('s')} AS encaisse
      FROM variant v
      JOIN article a ON a.id = v.article_id
      JOIN shop s ON s.id = a.shop_id
     WHERE v.id = ${variantId}::uuid
       FOR UPDATE OF v`;
  return v ?? null;
}

async function verrouillerExistante(tx: Prisma.TransactionClient, variantId: string) {
  const v = await verrouiller(tx, variantId);
  if (!v) throw erreurs.introuvable();
  return v;
}

interface Ligne {
  readonly id: string;
  readonly variant_id: string;
  readonly user_id: string | null;
  readonly quantity: number;
  readonly status: contrat.ReservationStatus;
  readonly origin: contrat.ReservationOrigin;
  readonly rank: number;
  readonly expires_at: Date | null;
  readonly suspended_since: Date | null;
}

const COLONNES = `id, variant_id, user_id, quantity, status, origin, rank, expires_at, suspended_since`;

async function lireLigne(tx: Prisma.TransactionClient, id: string): Promise<Ligne> {
  const [l] = await tx.$queryRawUnsafe<Ligne[]>(
    `SELECT ${COLONNES} FROM reservation WHERE id = $1::uuid`,
    id,
  );
  if (!l) throw erreurs.introuvable();
  return l;
}

/** La réservation, si elle est à ce porteur. Sinon 404 : celle d'un autre ne se devine pas. */
async function duPorteur(
  tx: Prisma.TransactionClient,
  porteur: Porteur,
  id: string,
): Promise<Ligne> {
  if (!UUID.test(id)) throw erreurs.introuvable();
  const [l] = await tx.$queryRawUnsafe<Ligne[]>(
    `SELECT ${COLONNES} FROM reservation
      WHERE id = $1::uuid AND (user_id = $2::uuid OR guest_session_id = $3::uuid)`,
    id,
    porteur.userId ?? null,
    porteur.guestSessionId ?? null,
  );
  if (!l) throw erreurs.introuvable();
  return l;
}

// ── Notifications ───────────────────────────────────────────────────────────

/**
 * Une notification in-app à un compte (D5) ; l'invité n'a pas de boîte.
 * F3.10 (D2) — elle porte de quoi reprendre : l'article (sa fiche), la
 * variante et la quantité demandées. « Reprendre » renvoie la même demande.
 */
async function notifier(
  tx: Prisma.TransactionClient,
  userId: string | null,
  cle: 'reservation_expired' | 'reservation_yours',
  v: Pick<Variante, 'id' | 'article' | 'article_id'>,
  r: { readonly id: string; readonly quantity: number },
) {
  if (!userId) return;
  const u = await tx.user.findUnique({ where: { id: userId }, select: { language: true } });
  const langue = (u?.language ?? 'mg') as Language;
  await tx.notification.create({
    data: {
      recipientId: userId,
      type: cle === 'reservation_expired' ? 'reservation.expiree' : 'reservation.servie',
      channel: 'in_app',
      title: translate(`notification.${cle}.title`, langue),
      body: translate(`notification.${cle}.body`, langue, { article: v.article }),
      data: {
        reservationId: r.id,
        articleId: v.article_id,
        variantId: v.id,
        quantity: r.quantity,
      },
    },
  });
}

// ── La file et l'expiration ────────────────────────────────────────────────

/**
 * RR-6 — sert la file d'une variante déjà verrouillée, dans l'ordre du rang :
 * chaque demande qui tient dans le disponible devient active, avec sa propre
 * durée pleine, et son porteur est prévenu. **La tête bloque la suite** —
 * une demande de 3 n'est pas doublée par une de 1 arrivée après elle —,
 * sauf si elle ne pourra JAMAIS tenir (plus grande que le stock physique) :
 * elle est alors annulée, et la suivante passe (revue). Une variante qui ne
 * se vend plus (article masqué, boutique gelée) ne sert personne (revue).
 */
async function servirFile(
  tx: Prisma.TransactionClient,
  v: Variante,
  r: Reglages,
  maintenant: Date,
): Promise<void> {
  if (!v.vendable) return;
  let disponible = v.stock - v.reserve;
  for (;;) {
    const [tete] = await tx.$queryRawUnsafe<Ligne[]>(
      `SELECT ${COLONNES} FROM reservation
        WHERE variant_id = $1::uuid AND status = 'queued'
        ORDER BY rank LIMIT 1 FOR UPDATE`,
      v.id,
    );
    if (!tete) return;
    if (tete.quantity > v.stock) {
      await tx.reservation.update({ where: { id: tete.id }, data: { status: 'cancelled' } });
      continue;
    }
    if (tete.quantity > disponible) return;
    await tx.reservation.update({
      where: { id: tete.id },
      data: {
        status: 'active',
        expiresAt: new Date(maintenant.getTime() + r.duree(tete.origin) * 1000),
      },
    });
    await tx.variant.update({
      where: { id: v.id },
      data: { reservedQuantity: { increment: tete.quantity } },
    });
    disponible -= tete.quantity;
    await notifier(tx, tete.user_id, 'reservation_yours', v, tete);
  }
}

/**
 * RR-7 — sur une variante déjà verrouillée :
 * 1. expire les actives échues — non suspendues, ou suspendues depuis plus
 *    que le plafond (revue : un paiement abandonné ne bloque pas le stock
 *    pour toujours) —, rend leur quantité, prévient leurs porteurs ;
 * 2. abandonne les demandes en file plus vieilles que le plafond (revue) ;
 * 3. sert la file — **toujours**, même si rien n'a expiré : un réassort ou
 *    une annulation a pu libérer du stock.
 * Renvoie le nombre de réservations actives expirées et la variante à jour.
 */
async function assainir(
  tx: Prisma.TransactionClient,
  v: Variante,
  r: Reglages,
  maintenant: Date,
): Promise<{ readonly expirees: number; readonly variante: Variante }> {
  const limiteSuspension = new Date(maintenant.getTime() - r.suspensionMaxS * 1000);
  const echues = await tx.$queryRaw<{ id: string; quantity: number; user_id: string | null }[]>`
    UPDATE reservation SET status = 'expired', suspended_since = NULL, updated_at = now()
     WHERE variant_id = ${v.id}::uuid AND status = 'active'
       AND ((suspended_since IS NULL AND expires_at <= ${maintenant})
            OR suspended_since <= ${limiteSuspension})
    RETURNING id, quantity, user_id`;
  const rendu = echues.reduce((s, e) => s + e.quantity, 0);
  if (rendu > 0) {
    await tx.variant.update({
      where: { id: v.id },
      data: { reservedQuantity: { decrement: rendu } },
    });
  }
  for (const e of echues) await notifier(tx, e.user_id, 'reservation_expired', v, e);
  const limiteFile = new Date(maintenant.getTime() - r.fileMaxS * 1000);
  await tx.$executeRaw`
    UPDATE reservation SET status = 'expired', updated_at = now()
     WHERE variant_id = ${v.id}::uuid AND status = 'queued' AND created_at <= ${limiteFile}`;
  const apres = { ...v, reserve: v.reserve - rendu };
  await servirFile(tx, apres, r, maintenant);
  return { expirees: echues.length, variante: (await verrouiller(tx, v.id)) ?? apres };
}

/**
 * Après une entrée ou une correction de stock (F1.6) : la file peut
 * maintenant tenir. Appelée par `stock.service`, sous le verrou de la
 * variante, dans sa transaction (revue — un réassort laissait la file figée).
 */
export async function apresChangementStock(
  tx: Prisma.TransactionClient,
  variantId: string,
  maintenant: Date = new Date(),
): Promise<void> {
  const v = await verrouiller(tx, variantId);
  if (v) await assainir(tx, v, await reglages(tx), maintenant);
}

// ── La vue ──────────────────────────────────────────────────────────────────

/** RR-10, D3 — la réponse : le reste calculé ici, la position calculée ici. */
async function vue(
  tx: Prisma.TransactionClient,
  r: Ligne,
  maintenant: Date,
): Promise<contrat.Reservation> {
  let remainingS: number | null = null;
  if (r.status === 'active' && r.expires_at) {
    const reference = r.suspended_since ?? maintenant;
    remainingS = Math.max(0, Math.ceil((r.expires_at.getTime() - reference.getTime()) / 1000));
  }
  let position: number | null = null;
  if (r.status === 'queued') {
    const [p] = await tx.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM reservation
       WHERE variant_id = ${r.variant_id}::uuid AND status = 'queued' AND rank < ${r.rank}`;
    position = (p?.n ?? 0) + 1;
  }
  return {
    id: r.id,
    variantId: r.variant_id,
    quantity: r.quantity,
    status: r.status,
    origin: r.origin,
    expiresAt: r.status === 'active' ? (r.expires_at?.toISOString() ?? null) : null,
    remainingS,
    position,
    suspended: r.suspended_since !== null,
  };
}

// ── Les opérations ─────────────────────────────────────────────────────────

/**
 * RR-1, RR-4, RR-5, RR-11 — « Je prends ». Dans une transaction :
 * 1. la variante verrouillée, et vendable (inconnue : 404) ; achetable
 *    depuis la fiche si l'origine est `catalogue` ; boutique qui encaisse
 *    (F1.15) ;
 * 2. assainie (échues expirées, file servie) : le disponible est exact ;
 * 3. une réservation vivante de ce porteur sur cette variante : rendue
 *    telle quelle, l'active d'abord (RR-4) ;
 * 4. assez de disponible et personne n'attend : active ;
 * 5. sinon, assez de stock physique : en file, au rang suivant (RR-5) ;
 * 6. sinon : `STOCK_INSUFFISANT` — il n'y a rien à attendre.
 */
export async function reserver(
  db: PrismaClient,
  porteur: Porteur,
  saisie: contrat.ReservationCreate,
  maintenant: Date = new Date(),
): Promise<{ readonly issue: Issue; readonly reservation: contrat.Reservation }> {
  const r = await reglages(db);
  return db.$transaction(async (tx) => {
    const v0 = await verrouiller(tx, saisie.variantId);
    if (!v0) throw erreurs.introuvable();
    if (!v0.vendable) throw ERREURS.RESERVATION_IMPOSSIBLE();
    if (saisie.liveStreamId) {
      // Revue — un direct inconnu, ou d'une autre boutique : pas une 500.
      const [d] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM live_stream
         WHERE id = ${saisie.liveStreamId}::uuid AND shop_id = ${v0.shop_id}::uuid
           -- V2-4a — « Je prends » en direct : seulement pendant le direct.
           AND status IN ('ongoing', 'paused')`;
      if (!d) throw ERREURS.RESERVATION_IMPOSSIBLE();
    }
    const { variante: v } = await assainir(tx, v0, r, maintenant);

    const [existante] = await tx.$queryRawUnsafe<Ligne[]>(
      `SELECT ${COLONNES} FROM reservation
        WHERE variant_id = $1::uuid AND status IN ('active', 'queued')
          AND (user_id = $2::uuid OR guest_session_id = $3::uuid)
        ORDER BY (status = 'active') DESC, created_at
        LIMIT 1`,
      v.id,
      porteur.userId ?? null,
      porteur.guestSessionId ?? null,
    );
    if (existante) return { issue: 'existante', reservation: await vue(tx, existante, maintenant) };

    // F1.15 — les refus APRÈS la réservation existante (revue) : RR-4 reste
    // idempotent — une demande rejouée (retour d'inscription, nouvel essai
    // réseau) rend la réservation posée, même si la boutique a coupé l'achat
    // depuis la fiche ou n'encaisse plus entre-temps. Seule une NOUVELLE
    // réservation est refusée.
    // RA-2 — coupé depuis la fiche, l'article ne se prend qu'en direct.
    if (saisie.origin === 'catalogue' && !v0.achat_fiche) throw ERREURS.RESERVATION_IMPOSSIBLE();
    // RA-3, D2 — ici et pas dans la route : un « Je prends » de direct passe
    // par le même moteur, et ne bloque pas non plus de stock pour un achat
    // qui ne pourrait pas être payé.
    if (!v0.encaisse) throw ERREURS.ENCAISSEMENT_INDISPONIBLE();

    const [file] = await tx.$queryRaw<{ n: number; max: number | null }[]>`
      SELECT count(*)::int AS n, max(rank)::int AS max FROM reservation
       WHERE variant_id = ${v.id}::uuid AND status = 'queued'`;
    const disponible = v.stock - v.reserve;
    const porteurs = {
      userId: porteur.userId ?? null,
      guestSessionId: porteur.guestSessionId ?? null,
    };
    const direct = saisie.liveStreamId ? { directId: saisie.liveStreamId } : {};

    if ((file?.n ?? 0) === 0 && disponible >= saisie.quantity) {
      const cree = await tx.reservation.create({
        data: {
          variantId: v.id,
          ...porteurs,
          ...direct,
          quantity: saisie.quantity,
          origin: saisie.origin,
          status: 'active',
          // L'horloge de l'application, comme l'échéance et le plafond de la
          // file : les deux dates se comparent entre elles, jamais à `now()`.
          createdAt: maintenant,
          expiresAt: new Date(maintenant.getTime() + r.duree(saisie.origin) * 1000),
        },
        select: { id: true },
      });
      await tx.variant.update({
        where: { id: v.id },
        data: { reservedQuantity: { increment: saisie.quantity } },
      });
      return {
        issue: 'creee',
        reservation: await vue(tx, await lireLigne(tx, cree.id), maintenant),
      };
    }

    if (v.stock >= saisie.quantity) {
      const cree = await tx.reservation.create({
        data: {
          variantId: v.id,
          ...porteurs,
          ...direct,
          quantity: saisie.quantity,
          origin: saisie.origin,
          status: 'queued',
          createdAt: maintenant,
          rank: (file?.max ?? 0) + 1,
        },
        select: { id: true },
      });
      return {
        issue: 'enFile',
        reservation: await vue(tx, await lireLigne(tx, cree.id), maintenant),
      };
    }

    throw ERREURS.STOCK_INSUFFISANT(Math.max(0, disponible));
  }, OPTIONS_TX);
}

/** Lire sa réservation — l'expirer si elle est échue, servir la file (RR-7, paresseuse). */
export async function lire(
  db: PrismaClient,
  porteur: Porteur,
  id: string,
  maintenant: Date = new Date(),
): Promise<contrat.Reservation> {
  const r = await reglages(db);
  return db.$transaction(async (tx) => {
    const l = await duPorteur(tx, porteur, id);
    if (l.status === 'active' || l.status === 'queued') {
      await assainir(tx, await verrouillerExistante(tx, l.variant_id), r, maintenant);
    }
    return vue(tx, await lireLigne(tx, id), maintenant);
  }, OPTIONS_TX);
}

/**
 * F3.1 — le panier : les réservations actives d'un compte, **non échues**,
 * les plus anciennes d'abord. Lecture seule, sans verrou : une échue que le
 * travail (5 s) n'a pas encore passée est simplement tue — la condition est
 * l'exacte négation de celle d'`assainir`. La file (`queued`) n'y est pas :
 * rien n'est encore à payer.
 */
export async function activesDuCompte(
  db: PrismaClient,
  userId: string,
  maintenant: Date = new Date(),
): Promise<contrat.Reservation[]> {
  const r = await reglages(db);
  const limiteSuspension = new Date(maintenant.getTime() - r.suspensionMaxS * 1000);
  const lignes = await db.$queryRawUnsafe<Ligne[]>(
    `SELECT ${COLONNES} FROM reservation
      WHERE user_id = $1::uuid AND status = 'active'
        AND ((suspended_since IS NULL AND expires_at > $2::timestamptz)
             OR suspended_since > $3::timestamptz)
      ORDER BY created_at, id`,
    userId,
    maintenant,
    limiteSuspension,
  );
  return Promise.all(lignes.map((l) => vue(db, l, maintenant)));
}

/**
 * Annuler sa réservation, active ou en file ; la file est servie dans les
 * deux cas (revue : une tête qui part libère la suite). Une réservation
 * **en paiement** (suspendue) ne s'annule pas : l'argent est peut-être déjà
 * parti (revue). Déjà terminée : rendue telle quelle, `deja: true` — sans
 * erreur, pour que l'expiration qui vient d'avoir lieu ne soit pas défaite
 * avec la transaction.
 */
export async function annuler(
  db: PrismaClient,
  porteur: Porteur,
  id: string,
  maintenant: Date = new Date(),
): Promise<{ readonly reservation: contrat.Reservation; readonly deja: boolean }> {
  const r = await reglages(db);
  return db.$transaction(async (tx) => {
    const avant = await duPorteur(tx, porteur, id);
    const { variante: v } = await assainir(
      tx,
      await verrouillerExistante(tx, avant.variant_id),
      r,
      maintenant,
    );
    const l = await lireLigne(tx, id);
    if (l.status !== 'active' && l.status !== 'queued') {
      return { reservation: await vue(tx, l, maintenant), deja: true };
    }
    if (l.suspended_since !== null) throw ERREURS.RESERVATION_EN_PAIEMENT();
    await tx.reservation.update({ where: { id }, data: { status: 'cancelled' } });
    const libere = l.status === 'active' ? l.quantity : 0;
    if (libere > 0) {
      await tx.variant.update({
        where: { id: v.id },
        data: { reservedQuantity: { decrement: libere } },
      });
    }
    await servirFile(tx, { ...v, reserve: v.reserve - libere }, r, maintenant);
    return { reservation: await vue(tx, await lireLigne(tx, id), maintenant), deja: false };
  }, OPTIONS_TX);
}

/**
 * D4 — une passe du travail d'expiration. Revue : **une transaction courte
 * par variante** (prise `FOR UPDATE SKIP LOCKED` — occupée par une vente,
 * elle est laissée au passage suivant ou à l'expiration paresseuse) ; une
 * erreur sur l'une n'arrête pas les autres. Renvoie le nombre expiré.
 */
export async function expirerEchues(
  db: PrismaClient,
  maintenant: Date = new Date(),
  limite = 100,
): Promise<number> {
  const r = await reglages(db);
  const limiteSuspension = new Date(maintenant.getTime() - r.suspensionMaxS * 1000);
  const candidates = await db.$queryRaw<{ variant_id: string }[]>`
    SELECT variant_id FROM reservation
     WHERE status = 'active'
       AND ((suspended_since IS NULL AND expires_at <= ${maintenant})
            OR suspended_since <= ${limiteSuspension})
     GROUP BY variant_id
     ORDER BY min(expires_at)
     LIMIT ${limite}`;
  let total = 0;
  for (const { variant_id } of candidates) {
    try {
      total += await db.$transaction(async (tx) => {
        const [libre] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM variant WHERE id = ${variant_id}::uuid FOR UPDATE SKIP LOCKED`;
        if (!libre) return 0;
        const v = await verrouiller(tx, variant_id);
        return v ? (await assainir(tx, v, r, maintenant)).expirees : 0;
      }, OPTIONS_TX);
    } catch (e) {
      console.error(`[expiration-reservation] variante ${variant_id} :`, e);
    }
  }
  return total;
}

/**
 * RR-8 — figer le temps (attente opérateur de paiement, coupure). La
 * variante d'abord, puis la réservation (ordre des verrous). Échue ou
 * terminée : `RESERVATION_TERMINEE`. Déjà suspendue : rien à faire.
 */
export async function suspendre(
  tx: Prisma.TransactionClient,
  id: string,
  maintenant: Date = new Date(),
): Promise<void> {
  await verrouillerExistante(tx, (await lireLigne(tx, id)).variant_id);
  const n = await tx.$executeRaw`
    UPDATE reservation SET suspended_since = ${maintenant}, updated_at = now()
     WHERE id = ${id}::uuid AND status = 'active' AND suspended_since IS NULL
       AND expires_at > ${maintenant}`;
  if (n === 0) {
    const l = await lireLigne(tx, id);
    if (!(l.status === 'active' && l.suspended_since !== null)) {
      throw ERREURS.RESERVATION_TERMINEE();
    }
  }
}

/**
 * RR-8 — reprendre : l'échéance est repoussée de l'écart exact de la
 * suspension. Rien de suspendu : `RESERVATION_TERMINEE` (revue — le silence
 * cachait une réservation expirée entre-temps).
 */
export async function reprendre(
  tx: Prisma.TransactionClient,
  id: string,
  maintenant: Date = new Date(),
): Promise<void> {
  await verrouillerExistante(tx, (await lireLigne(tx, id)).variant_id);
  const n = await tx.$executeRaw`
    UPDATE reservation
       SET expires_at = expires_at + (${maintenant}::timestamptz - suspended_since),
           suspended_since = NULL, updated_at = now()
     WHERE id = ${id}::uuid AND status = 'active' AND suspended_since IS NOT NULL`;
  if (n === 0) throw ERREURS.RESERVATION_TERMINEE();
}

/**
 * RR-9 — le paiement a réussi : la réservation devient une vente. Sous le
 * verrou de la variante : `consumed`, réservé ET stock baissent de la
 * quantité, un mouvement `sale`. Suspendue ou non, elle se consomme ; échue
 * (et non suspendue), non. Un panier de plusieurs variantes (F4) les
 * consommera dans l'ordre de leurs identifiants.
 */
export async function consommer(
  tx: Prisma.TransactionClient,
  id: string,
  auteurId: string | null,
  maintenant: Date = new Date(),
): Promise<void> {
  const v = await verrouillerExistante(tx, (await lireLigne(tx, id)).variant_id);
  const l = await lireLigne(tx, id);
  const echue = l.suspended_since === null && l.expires_at !== null && l.expires_at <= maintenant;
  if (l.status !== 'active' || echue) throw ERREURS.RESERVATION_TERMINEE();
  await tx.reservation.update({
    where: { id },
    data: { status: 'consumed', suspendedSince: null },
  });
  await tx.variant.update({
    where: { id: v.id },
    data: {
      reservedQuantity: { decrement: l.quantity },
      stockQuantity: { decrement: l.quantity },
    },
  });
  await tx.stockMovement.create({
    data: {
      variantId: v.id,
      type: 'sale',
      quantityDelta: -l.quantity,
      authorId: auteurId,
      reference: `reservation:${id}`,
    },
  });
  // Le stock a baissé : une tête de file plus grande que lui n'attendra plus.
  const w = await verrouiller(tx, v.id);
  if (w) await servirFile(tx, w, await reglages(tx), maintenant);
}

/**
 * F4.1 (D5) — le filet : un paiement confirmé dont la réservation n'est plus
 * consommable (expirée de justesse). Sous le verrou de la variante, la vente
 * passe **si le disponible la couvre encore** — réservé intact, stock baissé,
 * un mouvement `sale`. Sinon `false` : rien n'est écrit, l'appelant
 * rembourse. Jamais de stock négatif (RB1).
 */
export async function vendreSansReservation(
  tx: Prisma.TransactionClient,
  variantId: string,
  quantite: number,
  reference: string,
  maintenant: Date = new Date(),
): Promise<boolean> {
  const v = await verrouillerExistante(tx, variantId);
  if (v.stock - v.reserve < quantite) return false;
  await tx.variant.update({
    where: { id: v.id },
    data: { stockQuantity: { decrement: quantite } },
  });
  await tx.stockMovement.create({
    data: { variantId: v.id, type: 'sale', quantityDelta: -quantite, authorId: null, reference },
  });
  const w = await verrouiller(tx, v.id);
  if (w) await servirFile(tx, w, await reglages(tx), maintenant);
  return true;
}

/**
 * F3.8 — une commande annulée avant paiement rend ses réservations, **même
 * suspendues** (un paiement ouvert puis abandonné) : `cancelled`, réservé
 * rendu, file servie. Déjà terminée : rien à faire.
 */
export async function libererPourCommande(
  tx: Prisma.TransactionClient,
  id: string,
  maintenant: Date = new Date(),
): Promise<void> {
  const v = await verrouillerExistante(tx, (await lireLigne(tx, id)).variant_id);
  const l = await lireLigne(tx, id);
  if (l.status !== 'active' && l.status !== 'queued') return;
  await tx.reservation.update({
    where: { id },
    data: { status: 'cancelled', suspendedSince: null },
  });
  const libere = l.status === 'active' ? l.quantity : 0;
  if (libere > 0) {
    await tx.variant.update({
      where: { id: v.id },
      data: { reservedQuantity: { decrement: libere } },
    });
  }
  await servirFile(tx, { ...v, reserve: v.reserve - libere }, await reglages(tx), maintenant);
}

/**
 * F3.8 / F3.9 — une commande payée puis annulée avant expédition : la pièce
 * n'est jamais partie, elle retourne en vente. Stock rendu, un mouvement
 * `return_movement` (somme des mouvements = stock), file servie.
 */
export async function remettreEnVente(
  tx: Prisma.TransactionClient,
  variantId: string,
  quantite: number,
  reference: string,
  maintenant: Date = new Date(),
): Promise<void> {
  const v = await verrouillerExistante(tx, variantId);
  await tx.variant.update({
    where: { id: v.id },
    data: { stockQuantity: { increment: quantite } },
  });
  await tx.stockMovement.create({
    data: {
      variantId: v.id,
      type: 'return_movement',
      quantityDelta: quantite,
      authorId: null,
      reference,
    },
  });
  await servirFile(tx, { ...v, stock: v.stock + quantite }, await reglages(tx), maintenant);
}
