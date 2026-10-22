/**
 * verification-service.test.ts — le service de vérification boutique (F0.6)
 *
 * PostgreSQL réel (rôle restreint `jp_app` pour le service), faux prestataire
 * en mémoire. Chaque test répond à « qu'est-ce qui casse si on retire cette
 * ligne de `verification.ts` ? » : l'ordre prestataire-puis-base (rien d'écrit
 * sur une panne), l'idempotence par session (D5), le verrou consultatif qui
 * sérialise deux dépôts, le compare-and-swap de la décision (§6.3), RG-6 (le
 * numéro n'est posé qu'à l'approbation), R-V6 (minorité définitive, empreinte
 * posée), D4 (unicité de la pièce), la réconciliation (§7) et l'ordre
 * journal-puis-lien d'`accesDocument` (§9).
 *
 * L'état se lit en SQL brut avec le PROPRIÉTAIRE : on lit ce que la base
 * contient, pas ce que Prisma veut bien renvoyer.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { creerUtilisateur, unEmailNeuf } from './fixtures.js';
import {
  empreintePiece,
  verification,
  type DependancesVerification,
} from '../src/modules/identite/verification.js';
import { accesDocument } from '../src/modules/identite/accesDocument.js';
import {
  PrestataireIndisponible,
  type Decision,
  type DemandeSession,
  type Prestataire,
  type SessionPrestataire,
  type TypePiece,
} from '../src/modules/identite/prestataire/didit.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

const POIVRE = 'poivre-de-test-fixe-0123456789-abcdefghij';
const MSISDN = '0341234567';
const JOUR_MS = 24 * 3_600_000;

// ═══════════════════════════════════════════════════════════════════════════
// Le faux prestataire
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Se comporte comme Didit sur ce qui compte pour le service :
 *   - `creerSession` est idempotente par `vendorData` TANT QUE la session
 *     rendue n'est pas terminée (D5) ; une fois une décision finale lue, la
 *     création suivante rend une session NOUVELLE ;
 *   - `lireDecision` rend ce que le test a programmé ;
 *   - un interrupteur fait lever `PrestataireIndisponible` ;
 *   - chaque appel est compté.
 */
class FauxPrestataire implements Prestataire {
  indisponible = false;
  statutCreation = 'Not Started';
  readonly appels = { creerSession: 0, lireDecision: 0, lienPiece: 0 };
  readonly demandes: DemandeSession[] = [];
  readonly lues: string[] = [];
  /** Appelé au DÉBUT de `lienPiece`, avant qu'il ne lève. */
  surLienPiece: (() => Promise<void>) | null = null;
  lienLeve = false;

  private readonly courantes = new Map<string, string>();
  private readonly terminees = new Set<string>();
  private readonly decisions = new Map<string, Decision>();

  /** Liens demandés : `[sessionId, type]`, dans l'ordre. */
  readonly liensDemandes: Array<[string, TypePiece]> = [];
  /** Si posé, `creerSession` rend CET identifiant quoi qu'il arrive (défaut simulé de Didit). */
  sessionImposee: string | null = null;

  urlDe(sessionId: string): string {
    return `https://verify.didit.test/session/${sessionId}?jeton=porteur-${sessionId}`;
  }

  /** La prochaine création pour ce `vendorData` rend une session NOUVELLE (reprise après abandon). */
  oublier(vendorData: string): void {
    this.courantes.delete(vendorData);
  }

  programmer(decision: Decision): void {
    this.decisions.set(decision.session_id, decision);
  }

  async creerSession(demande: DemandeSession): Promise<SessionPrestataire> {
    this.appels.creerSession += 1;
    if (this.indisponible) throw new PrestataireIndisponible(503);
    this.demandes.push(demande);
    let id = this.sessionImposee ?? this.courantes.get(demande.vendorData);
    if (id === undefined || (this.sessionImposee === null && this.terminees.has(id))) {
      id = `sess-${randomUUID()}`;
      this.courantes.set(demande.vendorData, id);
    }
    return {
      sessionId: id,
      url: this.urlDe(id),
      statut: this.statutCreation,
      fluxId: 'wf-test',
      fluxVersion: 3,
    };
  }

  async lireDecision(sessionId: string): Promise<Decision> {
    this.appels.lireDecision += 1;
    this.lues.push(sessionId);
    if (this.indisponible) throw new PrestataireIndisponible(503);
    const d = this.decisions.get(sessionId);
    if (!d) throw new Error(`décision non programmée pour ${sessionId}`);
    if (d.status === 'Approved' || d.status === 'Declined') this.terminees.add(sessionId);
    return d;
  }

  async lienPiece(sessionId: string, type: TypePiece): Promise<string | null> {
    this.appels.lienPiece += 1;
    this.liensDemandes.push([sessionId, type]);
    if (this.surLienPiece) await this.surLienPiece();
    if (this.lienLeve) throw new PrestataireIndisponible(503);
    return `https://images.didit.test/${sessionId}/${type}`;
  }
}

function dependances(prestataire: Prestataire, maintenant?: () => Date): DependancesVerification {
  return { prestataire, poivre: POIVRE, ...(maintenant ? { maintenant } : {}) };
}

// ═══════════════════════════════════════════════════════════════════════════
// Les décisions programmées
// ═══════════════════════════════════════════════════════════════════════════

/** Une date de naissance qui donne `ans` années révolues aujourd'hui (à un jour près). */
function naissanceIlYA(ans: number): string {
  return new Date(Date.now() - (ans * 365.25 + 2) * JOUR_MS).toISOString().slice(0, 10);
}

function unNumeroDePiece(): string {
  return `1011${Math.floor(Math.random() * 1e8)
    .toString()
    .padStart(8, '0')}`;
}

function decisionApprouvee(
  sessionId: string,
  o: { naissance?: string; numero?: string; statut?: 'Approved' | 'Declined' } = {},
): Decision {
  return {
    session_id: sessionId,
    status: o.statut ?? 'Approved',
    id_verifications: [
      {
        status: 'Approved',
        warnings: [],
        date_of_birth: o.naissance ?? '1990-05-12',
        expiration_date: '2035-01-01',
        issuing_state: 'MDG',
        document_number: o.numero ?? unNumeroDePiece(),
      },
    ],
    liveness_checks: [{ status: 'Approved' }],
    face_matches: [{ status: 'Approved' }],
    aml_screenings: [{ status: 'Approved' }],
  };
}

/** 17 ans : Didit peut approuver (règle d'âge changée en console), JP refuse (R-V6). */
function decisionMineure(sessionId: string, numero: string): Decision {
  return decisionApprouvee(sessionId, { naissance: naissanceIlYA(17), numero });
}

/** Le nom déclaré ne correspond pas à la pièce : refus réparable. */
function decisionNomDifferent(sessionId: string): Decision {
  return {
    session_id: sessionId,
    status: 'Declined',
    id_verifications: [
      {
        status: 'Declined',
        warnings: [{ risk: 'FULL_NAME_MISMATCH_WITH_PROVIDED' }],
        date_of_birth: '1990-05-12',
        expiration_date: '2035-01-01',
        issuing_state: 'MDG',
        document_number: unNumeroDePiece(),
      },
    ],
    liveness_checks: [{ status: 'Approved' }],
    face_matches: [{ status: 'Approved' }],
    aml_screenings: [{ status: 'Approved' }],
  };
}

function decisionIntermediaire(sessionId: string, status: string): Decision {
  return { session_id: sessionId, status };
}

// ═══════════════════════════════════════════════════════════════════════════
// Fixtures et lectures
// ═══════════════════════════════════════════════════════════════════════════

/** Un utilisateur PROPRIÉTAIRE d'une boutique ; renvoie son identifiant. */
async function proprietaire(
  statut: 'unverified' | 'pending' | 'verified' | 'rejected' = 'unverified',
): Promise<string> {
  const u = await creerUtilisateur(base.prisma, unEmailNeuf('verif'));
  await base.prisma.shop.create({
    data: {
      name: 'Boutique de test',
      slug: `boutique-${randomUUID()}`,
      userId: u.id,
      verificationStatus: statut,
    },
  });
  return u.id;
}

async function dossiersDe(userId: string) {
  const { rows } = await base.proprietaire.query<{
    id: string;
    state: string;
    declared_msisdn: string | null;
    declared_holder_name: string | null;
    decision_reason: string | null;
    final_refusal: boolean;
  }>(
    `SELECT id, state::text, declared_msisdn, declared_holder_name, decision_reason, final_refusal
       FROM verification_request WHERE requester_id = $1 ORDER BY created_at`,
    [userId],
  );
  return rows;
}

async function tentativesDe(dossierId: string) {
  const { rows } = await base.proprietaire.query<{
    id: string;
    provider_session_id: string;
    provider_status: string;
    decided_at: Date | null;
    last_checked_at: Date | null;
    decision_reason: string | null;
  }>(
    `SELECT id, provider_session_id, provider_status, decided_at, last_checked_at, decision_reason
       FROM verification_session WHERE request_id = $1 ORDER BY created_at`,
    [dossierId],
  );
  return rows;
}

async function tentative(sessionId: string) {
  const { rows } = await base.proprietaire.query<{
    provider_status: string;
    decided_at: Date | null;
    last_checked_at: Date | null;
  }>(
    `SELECT provider_status, decided_at, last_checked_at
       FROM verification_session WHERE provider_session_id = $1`,
    [sessionId],
  );
  return rows[0]!;
}

async function boutiqueDe(userId: string) {
  const { rows } = await base.proprietaire.query<{
    verification_status: string;
    mobile_money_msisdn: string | null;
  }>(`SELECT verification_status::text, mobile_money_msisdn FROM shop WHERE user_id = $1`, [
    userId,
  ]);
  return rows[0]!;
}

async function journalDe(dossierId: string, action: string): Promise<number> {
  const { rows } = await base.proprietaire.query<{ n: string }>(
    `SELECT count(*)::text AS n FROM audit_log
      WHERE target_type = 'verification_request' AND target_id = $1 AND action = $2`,
    [dossierId, action],
  );
  return Number(rows[0]!.n);
}

/** Dépose pour un propriétaire neuf ; renvoie tout ce qu'un test a besoin de relire. */
async function deposerPourUnNeuf(faux: FauxPrestataire, nomTitulaire = 'RAKOTO Jean Claude') {
  const userId = await proprietaire();
  const reponse = await verification.deposer(base.prisma, dependances(faux), userId, {
    msisdn: MSISDN,
    nomTitulaire,
  });
  const sessionId = sessionDeReponse(faux, reponse.url);
  return { userId, reponse, sessionId };
}

function sessionDeReponse(faux: FauxPrestataire, url: string): string {
  const m = /session\/([^?]+)\?/.exec(url);
  if (!m) throw new Error(`URL inattendue : ${url}`);
  expect(faux.urlDe(m[1]!)).toBe(url);
  return m[1]!;
}

/** Recule `created_at` (et éventuellement `last_checked_at`) d'une tentative non décidée. */
async function vieillir(sessionId: string, creeIlYaMs: number, luIlYaMs?: number): Promise<void> {
  await base.proprietaire.query(
    `UPDATE verification_session
        SET created_at = now() - ($2::bigint * interval '1 millisecond'),
            last_checked_at = CASE WHEN $3::bigint IS NULL THEN last_checked_at
                                   ELSE now() - ($3::bigint * interval '1 millisecond') END
      WHERE provider_session_id = $1 AND decided_at IS NULL`,
    [sessionId, creeIlYaMs, luIlYaMs ?? null],
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// deposer
// ═══════════════════════════════════════════════════════════════════════════

describe('deposer', () => {
  it('nominal : dossier in_progress, tentative au statut rendu, boutique pending, numéro NON posé (RG-6)', async () => {
    const faux = new FauxPrestataire();
    const { userId, reponse, sessionId } = await deposerPourUnNeuf(faux);

    expect(reponse).toMatchObject({
      statut: 'en_cours',
      expireLe: null,
      url: faux.urlDe(sessionId),
    });
    expect(faux.demandes[0]).toEqual({
      vendorData: userId,
      nomTitulaire: 'RAKOTO Jean Claude',
      langue: 'fr',
    });

    const dossiers = await dossiersDe(userId);
    expect(dossiers).toHaveLength(1);
    expect(dossiers[0]).toMatchObject({
      id: reponse.dossierId,
      state: 'in_progress',
      declared_msisdn: MSISDN,
      declared_holder_name: 'RAKOTO Jean Claude',
      final_refusal: false,
    });

    const tentatives = await tentativesDe(reponse.dossierId);
    expect(tentatives).toHaveLength(1);
    expect(tentatives[0]).toMatchObject({
      id: reponse.tentativeId,
      provider_session_id: sessionId,
      provider_status: 'Not Started',
      decided_at: null,
    });

    // RG-6 : le numéro devient celui de la boutique à l'approbation, pas au dépôt.
    expect(await boutiqueDe(userId)).toEqual({
      verification_status: 'pending',
      mobile_money_msisdn: null,
    });
    expect(await journalDe(reponse.dossierId, 'verification.deposee')).toBe(1);
  });

  it("l'URL (droit au porteur) n'est écrite dans AUCUNE colonne (§3.2)", async () => {
    const faux = new FauxPrestataire();
    const { reponse, sessionId } = await deposerPourUnNeuf(faux);
    const jeton = `porteur-${sessionId}`;
    expect(reponse.url).toContain(jeton);

    for (const table of ['verification_session', 'verification_request', 'audit_log', 'shop']) {
      const { rows } = await base.proprietaire.query<{ n: string }>(
        `SELECT count(*)::text AS n FROM ${table} t
          WHERE row_to_json(t)::text LIKE '%' || $1 || '%'
             OR row_to_json(t)::text LIKE '%verify.didit.test%'`,
        [jeton],
      );
      expect({ table, n: rows[0]!.n }).toEqual({ table, n: '0' });
    }
  });

  it('deux dépôts de suite (même session rendue) : un dossier, une tentative, la même URL', async () => {
    const faux = new FauxPrestataire();
    const userId = await proprietaire();
    const deps = dependances(faux);
    const corps = { msisdn: MSISDN, nomTitulaire: 'RAKOTO Jean' };

    const a = await verification.deposer(base.prisma, deps, userId, corps);
    const b = await verification.deposer(base.prisma, deps, userId, corps);

    expect(b).toEqual(a);
    const dossiers = await dossiersDe(userId);
    expect(dossiers).toHaveLength(1);
    expect(await tentativesDe(dossiers[0]!.id)).toHaveLength(1);
    // Le dépôt rejoué n'est pas une tentative nouvelle : une seule ligne de journal.
    expect(await journalDe(a.dossierId, 'verification.deposee')).toBe(1);
  });

  it('un dépôt en cours ne change pas les valeurs déclarées (le second est une reprise, §8.1)', async () => {
    const faux = new FauxPrestataire();
    const userId = await proprietaire();
    const deps = dependances(faux);
    await verification.deposer(base.prisma, deps, userId, {
      msisdn: MSISDN,
      nomTitulaire: 'RAKOTO Jean',
    });
    await verification.deposer(base.prisma, deps, userId, {
      msisdn: '0329999999',
      nomTitulaire: 'AUTRE Nom',
    });

    const [d] = await dossiersDe(userId);
    expect(d).toMatchObject({ declared_msisdn: MSISDN, declared_holder_name: 'RAKOTO Jean' });
    expect(faux.demandes[1]!.nomTitulaire).toBe('RAKOTO Jean');
  });

  it('deux dépôts CONCURRENTS (Promise.all) : un seul dossier, une seule tentative (verrou consultatif)', async () => {
    const faux = new FauxPrestataire();
    const userId = await proprietaire();
    const deps = dependances(faux);
    const corps = { msisdn: MSISDN, nomTitulaire: 'RAKOTO Jean' };

    const [a, b] = await Promise.all([
      verification.deposer(base.prisma, deps, userId, corps),
      verification.deposer(base.prisma, deps, userId, corps),
    ]);

    expect(a.dossierId).toBe(b.dossierId);
    expect(a.tentativeId).toBe(b.tentativeId);
    const dossiers = await dossiersDe(userId);
    expect(dossiers).toHaveLength(1);
    expect(await tentativesDe(dossiers[0]!.id)).toHaveLength(1);
  });

  it("prestataire indisponible : PRESTATAIRE_INDISPONIBLE (503) et RIEN n'est écrit", async () => {
    const faux = new FauxPrestataire();
    faux.indisponible = true;
    const userId = await proprietaire();

    await expect(
      verification.deposer(base.prisma, dependances(faux), userId, {
        msisdn: MSISDN,
        nomTitulaire: 'RAKOTO Jean',
      }),
    ).rejects.toMatchObject({ code: 'PRESTATAIRE_INDISPONIBLE', statut: 503 });

    expect(faux.appels.creerSession).toBe(1);
    expect(await dossiersDe(userId)).toHaveLength(0);
    // La boutique n'est pas passée en `pending` pour un dépôt qui n'a pas eu lieu.
    expect((await boutiqueDe(userId)).verification_status).toBe('unverified');
  });

  it("sans boutique à soi : NON_AUTORISE, et le prestataire n'est pas appelé", async () => {
    const faux = new FauxPrestataire();
    const u = await creerUtilisateur(base.prisma, unEmailNeuf('verif'));
    await expect(
      verification.deposer(base.prisma, dependances(faux), u.id, {
        msisdn: MSISDN,
        nomTitulaire: 'RAKOTO Jean',
      }),
    ).rejects.toMatchObject({ code: 'NON_AUTORISE', statut: 403 });
    expect(faux.appels.creerSession).toBe(0);
  });

  it('boutique déjà verified : DOSSIER_DEJA_VALIDE (409), sans appel au prestataire', async () => {
    const faux = new FauxPrestataire();
    const userId = await proprietaire('verified');
    await expect(
      verification.deposer(base.prisma, dependances(faux), userId, {
        msisdn: MSISDN,
        nomTitulaire: 'RAKOTO Jean',
      }),
    ).rejects.toMatchObject({ code: 'DOSSIER_DEJA_VALIDE', statut: 409 });
    expect(faux.appels.creerSession).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// appliquerDecision
// ═══════════════════════════════════════════════════════════════════════════

describe('appliquerDecision', () => {
  it('Approved + majeur + numéro : approuvee, boutique verified AVEC le numéro déclaré, empreinte, journal', async () => {
    const faux = new FauxPrestataire();
    const { userId, reponse, sessionId } = await deposerPourUnNeuf(faux);
    const numero = unNumeroDePiece();
    faux.programmer(decisionApprouvee(sessionId, { numero }));

    const issue = await verification.appliquerDecision(base.prisma, dependances(faux), sessionId);
    expect(issue).toBe('approuvee');

    const [d] = await dossiersDe(userId);
    expect(d).toMatchObject({
      state: 'accepted',
      decision_reason: null,
      final_refusal: false,
    });
    expect(await boutiqueDe(userId)).toEqual({
      verification_status: 'verified',
      mobile_money_msisdn: MSISDN,
    });
    const [t] = await tentativesDe(reponse.dossierId);
    expect(t!.provider_status).toBe('Approved');
    expect(t!.decided_at).not.toBeNull();

    const { rows } = await base.proprietaire.query<{ user_id: string }>(
      `SELECT user_id FROM identity_fingerprint WHERE fingerprint = $1`,
      [empreintePiece(POIVRE, 'MDG', numero)],
    );
    expect(rows).toEqual([{ user_id: userId }]);
    expect(await journalDe(reponse.dossierId, 'verification.approuvee')).toBe(1);

    // Le numéro de pièce ne sort nulle part en clair.
    const fuite = await base.proprietaire.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM audit_log t WHERE row_to_json(t)::text LIKE '%' || $1 || '%'`,
      [numero],
    );
    expect(fuite.rows[0]!.n).toBe('0');
  });

  it('rejeu sur la même session : deja-decidee, aucune seconde écriture, aucun second appel', async () => {
    const faux = new FauxPrestataire();
    const { reponse, sessionId } = await deposerPourUnNeuf(faux);
    faux.programmer(decisionApprouvee(sessionId));
    const deps = dependances(faux);

    expect(await verification.appliquerDecision(base.prisma, deps, sessionId)).toBe('approuvee');
    const avant = await tentative(sessionId);
    expect(await verification.appliquerDecision(base.prisma, deps, sessionId)).toBe('deja-decidee');

    // La tentative décidée sort à la première ligne : le prestataire n'est pas relu.
    expect(faux.appels.lireDecision).toBe(1);
    expect(await tentative(sessionId)).toEqual(avant);
    expect(await journalDe(reponse.dossierId, 'verification.approuvee')).toBe(1);
  });

  it('deux appliquerDecision SIMULTANÉS : une seule approuvee (compare-and-swap)', async () => {
    const faux = new FauxPrestataire();
    const { reponse, sessionId } = await deposerPourUnNeuf(faux);
    faux.programmer(decisionApprouvee(sessionId));
    const deps = dependances(faux);

    const issues = await Promise.all([
      verification.appliquerDecision(base.prisma, deps, sessionId),
      verification.appliquerDecision(base.prisma, deps, sessionId),
    ]);

    expect(issues.filter((i) => i === 'approuvee')).toHaveLength(1);
    expect(issues.filter((i) => i === 'deja-decidee')).toHaveLength(1);
    expect(await journalDe(reponse.dossierId, 'verification.approuvee')).toBe(1);
  });

  it("statut intermédiaire, puis Approved, puis un 'In Review' en retard : la boutique reste verified", async () => {
    const faux = new FauxPrestataire();
    const { userId, reponse, sessionId } = await deposerPourUnNeuf(faux);
    const t0 = new Date();
    const deps = dependances(faux, () => t0);

    faux.programmer(decisionIntermediaire(sessionId, 'In Review'));
    expect(await verification.appliquerDecision(base.prisma, deps, sessionId)).toBe(
      'intermediaire',
    );
    const t = await tentative(sessionId);
    expect(t.provider_status).toBe('In Review');
    expect(t.decided_at).toBeNull();
    expect(t.last_checked_at?.getTime()).toBe(t0.getTime());
    expect((await dossiersDe(userId))[0]!.state).toBe('in_progress');
    expect((await boutiqueDe(userId)).verification_status).toBe('pending');

    faux.programmer(decisionApprouvee(sessionId));
    expect(await verification.appliquerDecision(base.prisma, deps, sessionId)).toBe('approuvee');

    // Webhook en retard : l'ordre d'arrivée ne compte pas (D2).
    faux.programmer(decisionIntermediaire(sessionId, 'In Review'));
    expect(await verification.appliquerDecision(base.prisma, deps, sessionId)).toBe('deja-decidee');
    expect((await tentative(sessionId)).provider_status).toBe('Approved');
    expect((await boutiqueDe(userId)).verification_status).toBe('verified');
    expect((await dossiersDe(userId))[0]!.id).toBe(reponse.dossierId);
  });

  it('17 ans : refusee MINEUR, refus définitif, empreinte POSÉE, et un nouveau dépôt → REFUS_DEFINITIF (403)', async () => {
    const faux = new FauxPrestataire();
    const { userId, reponse, sessionId } = await deposerPourUnNeuf(faux);
    const numero = unNumeroDePiece();
    faux.programmer(decisionMineure(sessionId, numero));
    const deps = dependances(faux);

    expect(await verification.appliquerDecision(base.prisma, deps, sessionId)).toBe('refusee');

    const [d] = await dossiersDe(userId);
    expect(d).toMatchObject({
      state: 'rejected',
      decision_reason: 'MINEUR',
      final_refusal: true,
    });
    expect((await boutiqueDe(userId)).verification_status).toBe('rejected');
    expect((await boutiqueDe(userId)).mobile_money_msisdn).toBeNull();
    // Anti-redépôt sous un autre compte (R-V6).
    const { rows } = await base.proprietaire.query<{ user_id: string }>(
      `SELECT user_id FROM identity_fingerprint WHERE fingerprint = $1`,
      [empreintePiece(POIVRE, 'MDG', numero)],
    );
    expect(rows).toEqual([{ user_id: userId }]);
    expect(await journalDe(reponse.dossierId, 'verification.refusee')).toBe(1);

    const appelsAvant = faux.appels.creerSession;
    await expect(
      verification.deposer(base.prisma, deps, userId, {
        msisdn: MSISDN,
        nomTitulaire: 'RAKOTO Jean',
      }),
    ).rejects.toMatchObject({ code: 'REFUS_DEFINITIF', statut: 403 });
    await expect(verification.tenter(base.prisma, deps, userId)).rejects.toMatchObject({
      code: 'REFUS_DEFINITIF',
    });
    expect(faux.appels.creerSession).toBe(appelsAvant);
  });

  it('même pièce déjà liée à un AUTRE compte : B refusé PIECE_DEJA_UTILISEE, boutique B rejected', async () => {
    const faux = new FauxPrestataire();
    const deps = dependances(faux);
    const numero = unNumeroDePiece();

    const a = await deposerPourUnNeuf(faux);
    faux.programmer(decisionApprouvee(a.sessionId, { numero }));
    expect(await verification.appliquerDecision(base.prisma, deps, a.sessionId)).toBe('approuvee');

    const b = await deposerPourUnNeuf(faux);
    // Même pièce, écrite autrement : l'empreinte normalise espaces et casse (D4).
    faux.programmer(
      decisionApprouvee(b.sessionId, { numero: ` ${numero.slice(0, 4)} ${numero.slice(4)} ` }),
    );
    expect(await verification.appliquerDecision(base.prisma, deps, b.sessionId)).toBe('refusee');

    const [d] = await dossiersDe(b.userId);
    expect(d).toMatchObject({
      state: 'rejected',
      decision_reason: 'PIECE_DEJA_UTILISEE',
      final_refusal: false,
    });
    expect(await boutiqueDe(b.userId)).toEqual({
      verification_status: 'rejected',
      mobile_money_msisdn: null,
    });
    expect((await boutiqueDe(a.userId)).verification_status).toBe('verified');
    // L'empreinte reste à A.
    const { rows } = await base.proprietaire.query<{ user_id: string }>(
      `SELECT user_id FROM identity_fingerprint WHERE fingerprint = $1`,
      [empreintePiece(POIVRE, 'MDG', numero)],
    );
    expect(rows).toEqual([{ user_id: a.userId }]);
    const [t] = await tentativesDe(b.reponse.dossierId);
    expect(t!.decision_reason).toBe('PIECE_DEJA_UTILISEE');
  });

  it('même pièce approuvée au MÊME instant sur deux comptes : un gagnant, le perdant échoue puis, rejoué, est refusé (D4, pas de skipDuplicates)', async () => {
    const faux = new FauxPrestataire();
    const deps = dependances(faux);
    const numero = unNumeroDePiece();
    const a = await deposerPourUnNeuf(faux);
    const b = await deposerPourUnNeuf(faux);
    faux.programmer(decisionApprouvee(a.sessionId, { numero }));
    faux.programmer(decisionApprouvee(b.sessionId, { numero }));

    const issues = await Promise.allSettled([
      verification.appliquerDecision(base.prisma, deps, a.sessionId),
      verification.appliquerDecision(base.prisma, deps, b.sessionId),
    ]);
    const gagne = (i: PromiseSettledResult<string>) =>
      i.status === 'fulfilled' && i.value === 'approuvee';
    expect(issues.filter(gagne)).toHaveLength(1);
    const perdant = gagne(issues[0]!) ? b : a;
    const gagnant = perdant === a ? b : a;
    const issuePerdant = issues[perdant === a ? 0 : 1]!;

    // Le perdant a l'une des deux issues correctes, selon que PostgreSQL a
    // chevauché les deux transactions ou les a passées l'une après l'autre :
    if (issuePerdant.status === 'rejected') {
      // chevauchées — l'unicité de l'empreinte l'a fait échouer, il a tout
      // annulé (même transaction) : sa tentative n'est pas décidée…
      expect((await tentative(perdant.sessionId)).decided_at).toBeNull();
      expect((await boutiqueDe(perdant.userId)).verification_status).toBe('pending');
      // … et le rejeu de la file le refuse.
      expect(await verification.appliquerDecision(base.prisma, deps, perdant.sessionId)).toBe(
        'refusee',
      );
    } else {
      // l'une après l'autre — la seconde a vu l'empreinte et refusé d'emblée.
      expect(issuePerdant.value).toBe('refusee');
    }
    // Dans les deux cas : une seule boutique vérifiée pour une pièce.
    expect((await dossiersDe(perdant.userId))[0]!.decision_reason).toBe('PIECE_DEJA_UTILISEE');
    expect((await boutiqueDe(gagnant.userId)).verification_status).toBe('verified');
    expect((await boutiqueDe(perdant.userId)).verification_status).toBe('rejected');
  });

  it('refus réparable (NOM_MOBILE_MONEY_DIFFERENT) puis dépôt au nom corrigé : dossier rouvert, nom remplacé, tentative NOUVELLE', async () => {
    const faux = new FauxPrestataire();
    const deps = dependances(faux);
    const { userId, reponse, sessionId } = await deposerPourUnNeuf(faux, 'RASOA Voahangi');
    faux.programmer(decisionNomDifferent(sessionId));

    expect(await verification.appliquerDecision(base.prisma, deps, sessionId)).toBe('refusee');
    expect((await dossiersDe(userId))[0]).toMatchObject({
      state: 'rejected',
      decision_reason: 'NOM_MOBILE_MONEY_DIFFERENT',
      final_refusal: false,
    });
    const refus = await verification.statut(base.prisma, userId);
    expect(refus).toMatchObject({
      statut: 'refusee',
      motif: 'NOM_MOBILE_MONEY_DIFFERENT',
      refusDefinitif: false,
      nomTitulaire: 'RASOA Voahangi',
    });

    const second = await verification.deposer(base.prisma, deps, userId, {
      msisdn: '0331112222',
      nomTitulaire: 'RASOA Voahangy',
    });

    expect(second.dossierId).toBe(reponse.dossierId);
    expect(second.tentativeId).not.toBe(reponse.tentativeId);
    const nouvelleSession = sessionDeReponse(faux, second.url);
    expect(nouvelleSession).not.toBe(sessionId);
    expect(faux.demandes.at(-1)!.nomTitulaire).toBe('RASOA Voahangy');

    const dossiers = await dossiersDe(userId);
    expect(dossiers).toHaveLength(1);
    expect(dossiers[0]).toMatchObject({
      state: 'in_progress',
      decision_reason: null,
      declared_holder_name: 'RASOA Voahangy',
      declared_msisdn: '0331112222',
    });
    expect(await tentativesDe(reponse.dossierId)).toHaveLength(2);
    expect((await boutiqueDe(userId)).verification_status).toBe('pending');

    // Et le statut suit la tentative en cours, avec le nom corrigé.
    expect(await verification.statut(base.prisma, userId)).toMatchObject({
      statut: 'en_cours',
      motif: null,
      nomTitulaire: 'RASOA Voahangy',
    });
  });

  it("session inconnue : 'inconnue', sans exception et sans appel au prestataire", async () => {
    const faux = new FauxPrestataire();
    expect(
      await verification.appliquerDecision(
        base.prisma,
        dependances(faux),
        `sess-inconnue-${randomUUID()}`,
      ),
    ).toBe('inconnue');
    expect(faux.appels.lireDecision).toBe(0);
  });

  it("prestataire indisponible à la relecture : l'erreur remonte (la file réessaie), rien n'est décidé", async () => {
    const faux = new FauxPrestataire();
    const { sessionId } = await deposerPourUnNeuf(faux);
    faux.indisponible = true;
    await expect(
      verification.appliquerDecision(base.prisma, dependances(faux), sessionId),
    ).rejects.toBeInstanceOf(PrestataireIndisponible);
    expect((await tentative(sessionId)).decided_at).toBeNull();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Seule la dernière tentative conclut — et ce qui arbitre dépôt et décision
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Le montage des tentatives anciennes : A est ouverte puis abandonnée, la
 * personne « Reprend » et Didit ouvre une session nouvelle B. A reste non
 * décidée — c'est son verdict tardif qu'on éprouve.
 */
async function deuxTentatives(faux: FauxPrestataire) {
  const { userId, reponse, sessionId: sessionA } = await deposerPourUnNeuf(faux);
  const deps = dependances(faux);
  faux.programmer(decisionIntermediaire(sessionA, 'Abandoned'));
  expect(await verification.appliquerDecision(base.prisma, deps, sessionA)).toBe('intermediaire');
  faux.oublier(userId);
  const b = await verification.tenter(base.prisma, deps, userId);
  const sessionB = sessionDeReponse(faux, b.url);
  expect(sessionB).not.toBe(sessionA);
  expect(b.dossierId).toBe(reponse.dossierId);
  expect(await tentativesDe(reponse.dossierId)).toHaveLength(2);
  return { userId, dossierId: reponse.dossierId, sessionA, sessionB, deps };
}

describe('seule la dernière tentative conclut le dossier', () => {
  it("refus tardif d'une tentative ANCIENNE : 'sans-effet', A décidée, dossier in_progress, boutique pending", async () => {
    const faux = new FauxPrestataire();
    const m = await deuxTentatives(faux);
    faux.programmer(decisionNomDifferent(m.sessionA));

    expect(await verification.appliquerDecision(base.prisma, m.deps, m.sessionA)).toBe(
      'sans-effet',
    );

    // La trace est là : A est décidée…
    const a = await tentative(m.sessionA);
    expect(a.provider_status).toBe('Declined');
    expect(a.decided_at).not.toBeNull();
    // … l'effet non : B reste ouverte, le dossier aussi.
    expect((await tentative(m.sessionB)).decided_at).toBeNull();
    expect((await dossiersDe(m.userId))[0]).toMatchObject({
      state: 'in_progress',
      decision_reason: null,
    });
    expect((await boutiqueDe(m.userId)).verification_status).toBe('pending');
    expect(await journalDe(m.dossierId, 'verification.refusee')).toBe(0);
  });

  it("approbation d'une tentative ANCIENNE : 'sans-effet', boutique NON vérifiée, numéro non posé, pas d'empreinte", async () => {
    const faux = new FauxPrestataire();
    const m = await deuxTentatives(faux);
    const numero = unNumeroDePiece();
    faux.programmer(decisionApprouvee(m.sessionA, { numero }));

    expect(await verification.appliquerDecision(base.prisma, m.deps, m.sessionA)).toBe(
      'sans-effet',
    );

    expect((await tentative(m.sessionA)).decided_at).not.toBeNull();
    expect((await dossiersDe(m.userId))[0]!.state).toBe('in_progress');
    expect(await boutiqueDe(m.userId)).toEqual({
      verification_status: 'pending',
      mobile_money_msisdn: null,
    });
    const { rows } = await base.proprietaire.query(
      `SELECT 1 FROM identity_fingerprint WHERE fingerprint = $1`,
      [empreintePiece(POIVRE, 'MDG', numero)],
    );
    expect(rows).toHaveLength(0);
    expect(await journalDe(m.dossierId, 'verification.approuvee')).toBe(0);

    // Et la dernière, elle, conclut toujours.
    faux.programmer(decisionApprouvee(m.sessionB));
    expect(await verification.appliquerDecision(base.prisma, m.deps, m.sessionB)).toBe('approuvee');
    expect((await boutiqueDe(m.userId)).verification_status).toBe('verified');
  });

  it("dossier déjà accepted, puis décision d'une autre tentative encore ouverte : 'sans-effet'", async () => {
    const faux = new FauxPrestataire();
    const m = await deuxTentatives(faux);
    faux.programmer(decisionApprouvee(m.sessionB));
    expect(await verification.appliquerDecision(base.prisma, m.deps, m.sessionB)).toBe('approuvee');

    faux.programmer(decisionNomDifferent(m.sessionA));
    expect(await verification.appliquerDecision(base.prisma, m.deps, m.sessionA)).toBe(
      'sans-effet',
    );

    expect((await tentative(m.sessionA)).decided_at).not.toBeNull();
    expect((await dossiersDe(m.userId))[0]).toMatchObject({
      state: 'accepted',
      decision_reason: null,
    });
    expect(await boutiqueDe(m.userId)).toEqual({
      verification_status: 'verified',
      mobile_money_msisdn: MSISDN,
    });
  });

  it('le prestataire rend une session DÉJÀ décidée : PRESTATAIRE_INDISPONIBLE (503) et le dossier reste rejected (retour arrière)', async () => {
    const faux = new FauxPrestataire();
    const deps = dependances(faux);
    const { userId, reponse, sessionId } = await deposerPourUnNeuf(faux, 'RASOA Voahangi');
    faux.programmer(decisionNomDifferent(sessionId));
    expect(await verification.appliquerDecision(base.prisma, deps, sessionId)).toBe('refusee');

    faux.sessionImposee = sessionId;
    await expect(
      verification.deposer(base.prisma, deps, userId, {
        msisdn: '0331112222',
        nomTitulaire: 'RASOA Voahangy',
      }),
    ).rejects.toMatchObject({ code: 'PRESTATAIRE_INDISPONIBLE', statut: 503 });

    // `rouvrirDossier` a été annulé avec la transaction : ni rouvert, ni renommé.
    expect(await dossiersDe(userId)).toEqual([
      expect.objectContaining({
        state: 'rejected',
        decision_reason: 'NOM_MOBILE_MONEY_DIFFERENT',
        declared_holder_name: 'RASOA Voahangi',
        declared_msisdn: MSISDN,
      }),
    ]);
    expect(await tentativesDe(reponse.dossierId)).toHaveLength(1);
    expect((await boutiqueDe(userId)).verification_status).toBe('rejected');
    expect(await journalDe(reponse.dossierId, 'verification.deposee')).toBe(1);

    // Le défaut passé, le dépôt se refait tel quel.
    faux.sessionImposee = null;
    const r = await verification.deposer(base.prisma, deps, userId, {
      msisdn: '0331112222',
      nomTitulaire: 'RASOA Voahangy',
    });
    expect(r.dossierId).toBe(reponse.dossierId);
    expect((await dossiersDe(userId))[0]!.state).toBe('in_progress');
  });

  it('course tenter ↔ appliquerDecision(Approved), 10 fois : jamais accepted + pending (verrou partagé)', async () => {
    const issues: string[] = [];
    for (let i = 0; i < 10; i += 1) {
      const faux = new FauxPrestataire();
      const deps = dependances(faux);
      const { userId, sessionId } = await deposerPourUnNeuf(faux);
      faux.programmer(decisionApprouvee(sessionId));

      const [t, d] = await Promise.allSettled([
        verification.tenter(base.prisma, deps, userId),
        verification.appliquerDecision(base.prisma, deps, sessionId),
      ]);
      // Seuls refus admissibles du côté « Reprendre » : le dossier a été
      // validé entre-temps, ou Didit a rendu la session qui vient d'être décidée.
      if (t.status === 'rejected') {
        expect(['DOSSIER_DEJA_VALIDE', 'PRESTATAIRE_INDISPONIBLE']).toContain(
          (t.reason as { code?: string }).code,
        );
      }
      expect(d.status).toBe('fulfilled');
      issues.push(`${t.status}/${d.status === 'fulfilled' ? d.value : 'x'}`);

      const [dossier] = await dossiersDe(userId);
      const boutique = await boutiqueDe(userId);
      if (dossier!.state === 'accepted') {
        expect(boutique).toEqual({ verification_status: 'verified', mobile_money_msisdn: MSISDN });
      } else {
        expect(dossier!.state).toBe('in_progress');
        expect(boutique.verification_status).toBe('pending');
      }
      if (boutique.verification_status === 'verified') expect(dossier!.state).toBe('accepted');
    }
    // Pour le rapport : quelles interleavings la course a réellement produites.
    expect(issues).toHaveLength(10);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// statut, tenter
// ═══════════════════════════════════════════════════════════════════════════

describe('statut', () => {
  it("'absente' sans dossier", async () => {
    const userId = await proprietaire();
    expect(await verification.statut(base.prisma, userId)).toEqual({
      statut: 'absente',
      dossierId: null,
      nomTitulaire: null,
      reprisePossible: false,
      url: null,
      motif: null,
      refusDefinitif: false,
      deposeLe: null,
      decideLe: null,
    });
  });

  it('sans boutique : NON_AUTORISE', async () => {
    const u = await creerUtilisateur(base.prisma, unEmailNeuf('verif'));
    await expect(verification.statut(base.prisma, u.id)).rejects.toMatchObject({
      code: 'NON_AUTORISE',
    });
  });

  it("'en_cours' : reprisePossible vrai si 'Abandoned', faux si 'In Progress' ; url toujours null", async () => {
    const faux = new FauxPrestataire();
    const deps = dependances(faux);
    const { userId, reponse, sessionId } = await deposerPourUnNeuf(faux, 'RABE Hery');

    faux.programmer(decisionIntermediaire(sessionId, 'In Progress'));
    await verification.appliquerDecision(base.prisma, deps, sessionId);
    expect(await verification.statut(base.prisma, userId)).toMatchObject({
      statut: 'en_cours',
      dossierId: reponse.dossierId,
      reprisePossible: false,
      url: null,
      decideLe: null,
    });

    faux.programmer(decisionIntermediaire(sessionId, 'Abandoned'));
    await verification.appliquerDecision(base.prisma, deps, sessionId);
    const s = await verification.statut(base.prisma, userId);
    expect(s).toMatchObject({
      statut: 'en_cours',
      reprisePossible: true,
      url: null,
      motif: null,
      nomTitulaire: 'RABE Hery',
    });
    expect(s.deposeLe).not.toBeNull();
  });

  it("'refusee' avec le motif ; 'verifiee' avec decideLe ; nomTitulaire = nom DÉCLARÉ", async () => {
    const faux = new FauxPrestataire();
    const deps = dependances(faux);

    const r = await deposerPourUnNeuf(faux, 'RAVELO Tiana');
    faux.programmer(decisionNomDifferent(r.sessionId));
    await verification.appliquerDecision(base.prisma, deps, r.sessionId);
    expect(await verification.statut(base.prisma, r.userId)).toMatchObject({
      statut: 'refusee',
      motif: 'NOM_MOBILE_MONEY_DIFFERENT',
      url: null,
      nomTitulaire: 'RAVELO Tiana',
    });

    const v = await deposerPourUnNeuf(faux, 'RANDRIA Mamy');
    const t0 = new Date('2026-09-26T08:00:00.000Z');
    faux.programmer(decisionApprouvee(v.sessionId));
    await verification.appliquerDecision(
      base.prisma,
      dependances(faux, () => t0),
      v.sessionId,
    );
    expect(await verification.statut(base.prisma, v.userId)).toMatchObject({
      statut: 'verifiee',
      dossierId: v.reponse.dossierId,
      motif: null,
      url: null,
      reprisePossible: false,
      decideLe: t0.toISOString(),
      nomTitulaire: 'RANDRIA Mamy',
    });
  });
});

describe('tenter', () => {
  it('sans dossier : INTROUVABLE (404), sans appel au prestataire', async () => {
    const faux = new FauxPrestataire();
    const userId = await proprietaire();
    await expect(verification.tenter(base.prisma, dependances(faux), userId)).rejects.toMatchObject(
      {
        code: 'INTROUVABLE',
        statut: 404,
      },
    );
    expect(faux.appels.creerSession).toBe(0);
  });

  it('avec un dossier en cours : rend la même session et la même URL (reprise)', async () => {
    const faux = new FauxPrestataire();
    const { userId, reponse } = await deposerPourUnNeuf(faux);
    const reprise = await verification.tenter(base.prisma, dependances(faux), userId);
    expect(reprise).toEqual(reponse);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// reconcilier (§7)
//
// L'horloge est l'horloge réelle : `created_at` est posé par la base, et les
// tentatives des autres tests (créées « maintenant ») ne sont pas mûres. On
// vieillit les lignes du test par une mise à jour du propriétaire.
// ═══════════════════════════════════════════════════════════════════════════

describe('reconcilier', () => {
  it('une tentative de 20 min jamais relue est relue et décidée : rattrapees = 1', async () => {
    const faux = new FauxPrestataire();
    const { userId, sessionId } = await deposerPourUnNeuf(faux);
    await vieillir(sessionId, 20 * 60_000);
    faux.programmer(decisionApprouvee(sessionId));

    const r = await verification.reconcilier(base.prisma, dependances(faux));

    expect(faux.lues).toContain(sessionId);
    expect(r.rattrapees).toBe(1);
    expect(r.relues).toBeGreaterThanOrEqual(1);
    expect((await tentative(sessionId)).decided_at).not.toBeNull();
    expect((await boutiqueDe(userId)).verification_status).toBe('verified');
  });

  it("une tentative relue il y a 5 min n'est pas relue", async () => {
    const faux = new FauxPrestataire();
    const { sessionId } = await deposerPourUnNeuf(faux);
    await vieillir(sessionId, 20 * 60_000, 5 * 60_000);
    faux.programmer(decisionApprouvee(sessionId));

    const r = await verification.reconcilier(base.prisma, dependances(faux));

    expect(faux.lues).not.toContain(sessionId);
    expect(r.rattrapees).toBe(0);
    expect((await tentative(sessionId)).decided_at).toBeNull();
  });

  it("une tentative non finale de plus de 30 jours est close 'Expired' : purgees = 1, non relue", async () => {
    const faux = new FauxPrestataire();
    const { sessionId } = await deposerPourUnNeuf(faux);
    await vieillir(sessionId, 31 * JOUR_MS);
    faux.programmer(decisionApprouvee(sessionId));
    const t0 = new Date();

    const r = await verification.reconcilier(
      base.prisma,
      dependances(faux, () => t0),
    );

    expect(r.purgees).toBe(1);
    expect(faux.lues).not.toContain(sessionId);
    const t = await tentative(sessionId);
    expect(t.provider_status).toBe('Expired');
    expect(t.decided_at).toBeNull();
    expect(t.last_checked_at?.getTime()).toBe(t0.getTime());
  });

  it("une tentative 'Expired' n'est jamais relue", async () => {
    const faux = new FauxPrestataire();
    const deps = dependances(faux);
    const { sessionId } = await deposerPourUnNeuf(faux);
    faux.programmer(decisionIntermediaire(sessionId, 'Expired'));
    await verification.appliquerDecision(base.prisma, deps, sessionId);
    await vieillir(sessionId, 2 * 3_600_000, 3_600_000);
    const lectures = faux.appels.lireDecision;

    const r = await verification.reconcilier(base.prisma, deps);

    expect(faux.appels.lireDecision).toBe(lectures);
    expect(faux.lues.filter((s) => s === sessionId)).toHaveLength(1);
    expect(r.purgees).toBe(0);
  });

  it('une tentative en panne ne bloque pas les suivantes', async () => {
    const faux = new FauxPrestataire();
    const enPanne = await deposerPourUnNeuf(faux); // aucune décision programmée : lireDecision lève
    const saine = await deposerPourUnNeuf(faux);
    await vieillir(enPanne.sessionId, 40 * 60_000);
    await vieillir(saine.sessionId, 20 * 60_000);
    faux.programmer(decisionApprouvee(saine.sessionId));

    const r = await verification.reconcilier(base.prisma, dependances(faux));

    expect(faux.lues).toEqual(expect.arrayContaining([enPanne.sessionId, saine.sessionId]));
    expect(r.rattrapees).toBe(1);
    expect((await tentative(saine.sessionId)).decided_at).not.toBeNull();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// accesDocument (§9)
// ═══════════════════════════════════════════════════════════════════════════

describe('accesDocument', () => {
  it.each(['', '   \t '])(
    'motif %j : MOTIF_OBLIGATOIRE, AUCUNE ligne de journal, aucun appel',
    async (motif) => {
      const faux = new FauxPrestataire();
      const { userId, reponse } = await deposerPourUnNeuf(faux);

      await expect(
        accesDocument(base.prisma, faux, {
          dossierId: reponse.dossierId,
          type: 'recto',
          motif,
          acteurId: userId,
        }),
      ).rejects.toMatchObject({ code: 'MOTIF_OBLIGATOIRE', statut: 400 });

      expect(await journalDe(reponse.dossierId, 'verification.piece.acces')).toBe(0);
      expect(faux.appels.lienPiece).toBe(0);
    },
  );

  it("motif fourni : la ligne de journal existe AVANT l'appel au prestataire, même s'il échoue", async () => {
    const faux = new FauxPrestataire();
    const { userId, reponse } = await deposerPourUnNeuf(faux);
    let lignesAuMomentDeLAppel = -1;
    faux.surLienPiece = async () => {
      lignesAuMomentDeLAppel = await journalDe(reponse.dossierId, 'verification.piece.acces');
    };
    faux.lienLeve = true;

    await expect(
      accesDocument(base.prisma, faux, {
        dossierId: reponse.dossierId,
        type: 'portrait',
        motif: '  Litige n° 42  ',
        acteurId: userId,
      }),
    ).rejects.toBeInstanceOf(PrestataireIndisponible);

    expect(faux.appels.lienPiece).toBe(1);
    expect(lignesAuMomentDeLAppel).toBe(1);
    const { rows } = await base.proprietaire.query<{ actor_id: string; after: unknown }>(
      `SELECT actor_id, after FROM audit_log
        WHERE target_id = $1 AND action = 'verification.piece.acces'`,
      [reponse.dossierId],
    );
    expect(rows).toEqual([
      { actor_id: userId, after: { type: 'portrait', motif: 'Litige n° 42' } },
    ]);
  });

  it('chaque consultation est une ligne de plus, et le lien est rendu', async () => {
    const faux = new FauxPrestataire();
    const { userId, reponse, sessionId } = await deposerPourUnNeuf(faux);
    const demande = {
      dossierId: reponse.dossierId,
      type: 'recto' as const,
      motif: 'Réquisition',
      acteurId: userId,
    };

    expect(await accesDocument(base.prisma, faux, demande)).toBe(
      `https://images.didit.test/${sessionId}/recto`,
    );
    await accesDocument(base.prisma, faux, demande);
    expect(await journalDe(reponse.dossierId, 'verification.piece.acces')).toBe(2);
  });

  it('une tentative DÉCIDÉE ancienne et une ouverte plus récente : lienPiece reçoit la session DÉCIDÉE', async () => {
    const faux = new FauxPrestataire();
    const deps = dependances(faux);
    const { userId, reponse, sessionId: decidee } = await deposerPourUnNeuf(faux);
    faux.programmer(decisionNomDifferent(decidee));
    expect(await verification.appliquerDecision(base.prisma, deps, decidee)).toBe('refusee');
    const second = await verification.deposer(base.prisma, deps, userId, {
      msisdn: MSISDN,
      nomTitulaire: 'RAKOTO Jean Claude',
    });
    const ouverte = sessionDeReponse(faux, second.url);
    expect(ouverte).not.toBe(decidee);
    expect(second.dossierId).toBe(reponse.dossierId);

    const lien = await accesDocument(base.prisma, faux, {
      dossierId: reponse.dossierId,
      type: 'recto',
      motif: 'Litige sur le refus',
      acteurId: userId,
    });

    expect(faux.liensDemandes).toEqual([[decidee, 'recto']]);
    expect(lien).toBe(`https://images.didit.test/${decidee}/recto`);
  });

  it('sans tentative décidée : lienPiece reçoit la dernière ouverte', async () => {
    const faux = new FauxPrestataire();
    const { userId, reponse, sessionId } = await deposerPourUnNeuf(faux);
    await accesDocument(base.prisma, faux, {
      dossierId: reponse.dossierId,
      type: 'verso',
      motif: 'Réquisition',
      acteurId: userId,
    });
    expect(faux.liensDemandes).toEqual([[sessionId, 'verso']]);
  });

  it('dossier sans tentative : INTROUVABLE, sans journal', async () => {
    const faux = new FauxPrestataire();
    const dossierId = randomUUID();
    await expect(
      accesDocument(base.prisma, faux, {
        dossierId,
        type: 'recto',
        motif: 'Litige',
        acteurId: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'INTROUVABLE' });
    expect(await journalDe(dossierId, 'verification.piece.acces')).toBe(0);
  });
});
