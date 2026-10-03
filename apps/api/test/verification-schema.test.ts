/**
 * verification-schema.test.ts — les garanties en base de la vérification (F0.6)
 *
 * Même règle que `schema-complet.test.ts` : chaque test répond à « qu'est-ce
 * qui casse si on retire cette ligne de la migration ? ». On n'éprouve pas la
 * présence des tables `verification_session` et `identity_fingerprint` ; on
 * éprouve ce qu'aucune relecture ne garantirait : les droits retirés à
 * `jp_app` (R-V6), l'unicité qui rend un webhook idempotent, les `CHECK` qui
 * lient la date de décision au statut, le compare-and-swap de §6.3 et le
 * déclencheur qui fige une tentative décidée (invariant 3).
 *
 * Quand un refus doit venir des DROITS et non d'une règle générale, on fait
 * la contre-épreuve avec le propriétaire : il peut ce que `jp_app` ne peut pas.
 * À l'inverse, quand la règle doit tenir quel que soit le rôle (déclencheur),
 * on vérifie que le propriétaire est refusé lui aussi.
 */
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

const DROITS_REFUSES = '42501';
const DOUBLON = '23505';
const CONTROLE_VIOLE = '23514';
const LEVEE_PLPGSQL = 'P0001';
/**
 * `ON DELETE RESTRICT` lève `restrict_violation` (23001), et non
 * `foreign_key_violation` (23503) — ce dernier est celui de `NO ACTION`.
 */
const SUPPRESSION_RESTREINTE = '23001';

let compteur = 0;
function unique(prefixe: string): string {
  compteur += 1;
  return `${prefixe}-${Date.now()}-${compteur}`;
}

/** Une empreinte au bon format : 64 caractères hexadécimaux minuscules. */
function empreinte(): string {
  return randomBytes(32).toString('hex');
}

async function utilisateur(): Promise<string> {
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`,
    [`${unique('u')}@jp.mg`],
  );
  return rows[0]!.id;
}

async function dossier(): Promise<string> {
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO verification_request (id, requester_id, state)
     VALUES (gen_random_uuid(), $1, 'pending') RETURNING id`,
    [await utilisateur()],
  );
  return rows[0]!.id;
}

/** Un dossier refusé pour de bon (minorité, R-V6) ; renvoie son `id`. */
async function dossierFermeDefinitivement(): Promise<string> {
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO verification_request (id, requester_id, state, final_refusal)
     VALUES (gen_random_uuid(), $1, 'rejected', true) RETURNING id`,
    [await utilisateur()],
  );
  return rows[0]!.id;
}

/** Une tentative non décidée ; renvoie son `provider_session_id`. */
async function tentative(statut = 'In Progress'): Promise<string> {
  const session = unique('didit');
  await base.appli.query(
    `INSERT INTO verification_session
       (id, request_id, provider_session_id, workflow_id, workflow_version, provider_status)
     VALUES (gen_random_uuid(), $1, $2, 'wf', 1, $3)`,
    [await dossier(), session, statut],
  );
  return session;
}

/** Une tentative déjà décidée (`Approved`, `decided_at` posé). */
async function tentativeDecidee(): Promise<string> {
  const session = unique('didit');
  await base.appli.query(
    `INSERT INTO verification_session
       (id, request_id, provider_session_id, workflow_id, workflow_version,
        provider_status, decided_at)
     VALUES (gen_random_uuid(), $1, $2, 'wf', 1, 'Approved', now())`,
    [await dossier(), session],
  );
  return session;
}

describe('identity_fingerprint — une empreinte, un compte (invariant 4, R-V6)', () => {
  it("jp_app écrit et lit l'empreinte, mais ne peut ni la modifier ni l'effacer", async () => {
    // Sans le REVOKE, un mineur refusé effacerait sa ligne et redéposerait
    // sous un autre compte : R-V6 contourné en une requête.
    const fp = empreinte();
    const proprietaireDuCompte = await utilisateur();
    const { rowCount } = await base.appli.query(
      `INSERT INTO identity_fingerprint (fingerprint, user_id) VALUES ($1, $2)`,
      [fp, proprietaireDuCompte],
    );
    expect(rowCount).toBe(1);

    const { rows } = await base.appli.query<{ user_id: string }>(
      `SELECT user_id FROM identity_fingerprint WHERE fingerprint = $1`,
      [fp],
    );
    expect(rows[0]!.user_id).toBe(proprietaireDuCompte);

    await expect(
      base.appli.query(`UPDATE identity_fingerprint SET user_id = $1 WHERE fingerprint = $2`, [
        await utilisateur(),
        fp,
      ]),
    ).rejects.toMatchObject({ code: DROITS_REFUSES });
    await expect(
      base.appli.query(`DELETE FROM identity_fingerprint WHERE fingerprint = $1`, [fp]),
    ).rejects.toMatchObject({ code: DROITS_REFUSES });
  });

  it('contre-épreuve : le propriétaire, lui, peut effacer — le refus vient bien des droits de jp_app', async () => {
    const fp = empreinte();
    await base.appli.query(
      `INSERT INTO identity_fingerprint (fingerprint, user_id) VALUES ($1, $2)`,
      [fp, await utilisateur()],
    );
    const { rowCount } = await base.proprietaire.query(
      `DELETE FROM identity_fingerprint WHERE fingerprint = $1`,
      [fp],
    );
    expect(rowCount).toBe(1);
  });

  it('la même pièce pour un second compte est refusée (clé primaire)', async () => {
    const fp = empreinte();
    await base.appli.query(
      `INSERT INTO identity_fingerprint (fingerprint, user_id) VALUES ($1, $2)`,
      [fp, await utilisateur()],
    );
    await expect(
      base.appli.query(`INSERT INTO identity_fingerprint (fingerprint, user_id) VALUES ($1, $2)`, [
        fp,
        await utilisateur(),
      ]),
    ).rejects.toMatchObject({ code: DOUBLON });
  });

  it("un numéro de pièce en clair n'est pas une empreinte : refus du CHECK", async () => {
    // Le jour où le HMAC est oublié, c'est le numéro de CIN qui arriverait ici.
    await expect(
      base.appli.query(`INSERT INTO identity_fingerprint (fingerprint, user_id) VALUES ($1, $2)`, [
        '101234567890',
        await utilisateur(),
      ]),
    ).rejects.toMatchObject({
      code: CONTROLE_VIOLE,
      constraint: 'identity_fingerprint_fingerprint_check',
    });
  });
  it('une empreinte en majuscules ou tronquée est refusée', async () => {
    // Deux écritures d'une même empreinte ne doivent pas coexister : une en
    // majuscules contournerait la clé primaire.
    const valeur = empreinte();
    for (const fautive of [valeur.toUpperCase(), valeur.slice(0, 63)]) {
      await expect(
        base.appli.query(
          `INSERT INTO identity_fingerprint (fingerprint, user_id) VALUES ($1, $2)`,
          [fautive, await utilisateur()],
        ),
      ).rejects.toMatchObject({ code: CONTROLE_VIOLE });
    }
  });

  it('un compte qui porte une empreinte ne peut pas être effacé (RESTRICT)', async () => {
    const moi = await utilisateur();
    await base.appli.query(
      `INSERT INTO identity_fingerprint (fingerprint, user_id) VALUES ($1, $2)`,
      [empreinte(), moi],
    );
    await expect(
      base.proprietaire.query(`DELETE FROM app_user WHERE id = $1`, [moi]),
    ).rejects.toMatchObject({ code: SUPPRESSION_RESTREINTE });
  });
});

describe('verification_session — la tentative et sa décision (invariant 3, §6.3)', () => {
  it('un même `provider_session_id` ne donne pas deux tentatives (idempotence du webhook)', async () => {
    const session = await tentative();
    await expect(
      base.appli.query(
        `INSERT INTO verification_session
           (id, request_id, provider_session_id, workflow_id, workflow_version, provider_status)
         VALUES (gen_random_uuid(), $1, $2, 'wf', 1, 'Not Started')`,
        [await dossier(), session],
      ),
    ).rejects.toMatchObject({ code: DOUBLON });
  });

  it('décidée ⇔ finale : un statut final sans date est refusé', async () => {
    // Une tentative Approved sans `decided_at` repasserait le compare-and-swap.
    await expect(
      base.appli.query(
        `INSERT INTO verification_session
           (id, request_id, provider_session_id, workflow_id, workflow_version, provider_status)
         VALUES (gen_random_uuid(), $1, $2, 'wf', 1, 'Approved')`,
        [await dossier(), unique('didit')],
      ),
    ).rejects.toMatchObject({
      code: CONTROLE_VIOLE,
      constraint: 'verification_session_decided_iff_final_check',
    });
  });

  it('décidée ⇔ finale : une date de décision sur un statut non final est refusée', async () => {
    // Une tentative datée mais « In Review » ne passerait plus jamais le CAS.
    await expect(
      base.appli.query(
        `INSERT INTO verification_session
           (id, request_id, provider_session_id, workflow_id, workflow_version,
            provider_status, decided_at)
         VALUES (gen_random_uuid(), $1, $2, 'wf', 1, 'In Review', now())`,
        [await dossier(), unique('didit')],
      ),
    ).rejects.toMatchObject({
      code: CONTROLE_VIOLE,
      constraint: 'verification_session_decided_iff_final_check',
    });
  });

  it('le compare-and-swap touche une ligne la première fois, zéro la seconde', async () => {
    // C'est la base qui arbitre : un rejeu, la réconciliation ou un second
    // travailleur arrive après, trouve `decided_at` posé et ne fait rien.
    const session = await tentative('In Review');
    const cas = `UPDATE verification_session
                    SET provider_status = 'Approved', decided_at = now()
                  WHERE provider_session_id = $1 AND decided_at IS NULL`;

    const premier = await base.appli.query(cas, [session]);
    expect(premier.rowCount).toBe(1);

    const second = await base.appli.query(cas, [session]);
    expect(second.rowCount).toBe(0);
  });

  it('une tentative décidée ne se modifie plus, même sans la condition du CAS', async () => {
    // L'UPDATE « écrit à la main un jour d'incident » : pas de `decided_at IS
    // NULL`, et un retour vers un statut non final qui satisferait le CHECK.
    const session = await tentativeDecidee();
    await expect(
      base.appli.query(
        `UPDATE verification_session SET provider_status = 'In Review', decided_at = NULL
          WHERE provider_session_id = $1`,
        [session],
      ),
    ).rejects.toMatchObject({ code: LEVEE_PLPGSQL });
  });

  it('le filtre du CAS évite le déclencheur : zéro ligne, et aucune exception', async () => {
    // Le contrat laissé au backend : un rejeu arrive sur une tentative déjà
    // décidée. Le `WHERE decided_at IS NULL` écarte la ligne AVANT que le
    // déclencheur BEFORE UPDATE ne soit appelé — il ne se déclenche que pour
    // les lignes retenues. Le rejeu reçoit donc « 0 ligne », pas une erreur.
    const session = await tentativeDecidee();
    const { rowCount } = await base.appli.query(
      `UPDATE verification_session SET provider_status = 'In Review'
        WHERE provider_session_id = $1 AND decided_at IS NULL`,
      [session],
    );
    expect(rowCount).toBe(0);
  });

  it('le déclencheur ne dépend pas du rôle : le propriétaire est refusé lui aussi', async () => {
    const session = await tentativeDecidee();
    await expect(
      base.proprietaire.query(
        `UPDATE verification_session SET provider_status = 'In Review', decided_at = NULL
          WHERE provider_session_id = $1`,
        [session],
      ),
    ).rejects.toMatchObject({ code: LEVEE_PLPGSQL });
  });

  it('une tentative non décidée reste modifiable (verdicts écrits après coup)', async () => {
    const session = await tentative('In Progress');
    const { rowCount } = await base.appli.query(
      `UPDATE verification_session
          SET last_checked_at = now(), provider_status = 'In Review'
        WHERE provider_session_id = $1`,
      [session],
    );
    expect(rowCount).toBe(1);
  });

  it('jp_app ne peut pas effacer une tentative : elle EST la trace du décideur (DP-05)', async () => {
    const session = await tentative();
    await expect(
      base.appli.query(`DELETE FROM verification_session WHERE provider_session_id = $1`, [
        session,
      ]),
    ).rejects.toMatchObject({ code: DROITS_REFUSES });
  });

  it('contre-épreuve : le propriétaire, lui, peut effacer une tentative — le refus vient des droits de jp_app', async () => {
    const session = await tentative();
    const { rowCount } = await base.proprietaire.query(
      `DELETE FROM verification_session WHERE provider_session_id = $1`,
      [session],
    );
    expect(rowCount).toBe(1);
  });
  it('deux tentatives APPROUVÉES sur un même dossier sont acceptées par la base', async () => {
    // `provider_status` recopie le prestataire, qui peut approuver une
    // tentative abandonnée en retard ET celle qui l'a remplacée. Un index
    // « une seule Approved par dossier » faisait échouer la seconde — la
    // boutique restait `pending`. Il a été retiré : c'est le code (« seule la
    // dernière tentative conclut ») qui tient l'invariant 2.
    const d = await dossier();
    for (let i = 0; i < 2; i += 1) {
      await base.appli.query(
        `INSERT INTO verification_session
           (id, request_id, provider_session_id, workflow_id, workflow_version,
            provider_status, decided_at)
         VALUES (gen_random_uuid(), $1, $2, 'wf', 1, 'Approved', now())`,
        [d, unique('didit')],
      );
    }
  });

  it('un statut prestataire inconnu est accepté (D10)', async () => {
    // Un statut inventé un mardi matin par le prestataire ne doit pas fermer
    // les dépôts : la base n'impose pas de vocabulaire.
    expect(await tentative('Statut Inconnu Demain')).toBeTruthy();
  });

  it('une version de flux nulle ou négative est refusée', async () => {
    await expect(
      base.appli.query(
        `INSERT INTO verification_session
           (id, request_id, provider_session_id, workflow_id, workflow_version, provider_status)
         VALUES (gen_random_uuid(), $1, $2, 'wf', 0, 'Not Started')`,
        [await dossier(), unique('didit')],
      ),
    ).rejects.toMatchObject({ code: CONTROLE_VIOLE });
  });

  it('`warnings` vaut un tableau vide par défaut, et jamais NULL', async () => {
    const session = await tentative();
    const { rows } = await base.appli.query<{ warnings: string[] }>(
      `SELECT warnings FROM verification_session WHERE provider_session_id = $1`,
      [session],
    );
    expect(rows[0]!.warnings).toEqual([]);
    await expect(
      base.appli.query(
        `UPDATE verification_session SET warnings = NULL WHERE provider_session_id = $1`,
        [session],
      ),
    ).rejects.toMatchObject({ code: '23502' });
  });

  it('un dossier qui porte une tentative ne peut pas être effacé (RESTRICT)', async () => {
    const d = await dossier();
    await base.appli.query(
      `INSERT INTO verification_session
         (id, request_id, provider_session_id, workflow_id, workflow_version, provider_status)
       VALUES (gen_random_uuid(), $1, $2, 'wf', 1, 'In Progress')`,
      [d, unique('didit')],
    );
    await expect(
      base.proprietaire.query(`DELETE FROM verification_request WHERE id = $1`, [d]),
    ).rejects.toMatchObject({ code: SUPPRESSION_RESTREINTE });
  });
});

describe('verification_request — le refus définitif (R-V6)', () => {
  it("un dossier `pending` ne peut pas être marqué définitif : aucun verdict n'a été rendu", async () => {
    await expect(
      base.appli.query(
        `INSERT INTO verification_request (id, requester_id, state, final_refusal)
         VALUES (gen_random_uuid(), $1, 'pending', true)`,
        [await utilisateur()],
      ),
    ).rejects.toMatchObject({
      code: CONTROLE_VIOLE,
      constraint: 'verification_request_final_refusal_check',
    });
  });

  it('un dossier `rejected` peut être marqué définitif', async () => {
    const { rowCount } = await base.appli.query(
      `INSERT INTO verification_request (id, requester_id, state, final_refusal)
       VALUES (gen_random_uuid(), $1, 'rejected', true)`,
      [await utilisateur()],
    );
    expect(rowCount).toBe(1);
  });

  it('un dossier fermé définitivement ne se rouvre pas : jp_app est refusé', async () => {
    // Pour un nouveau dépôt sur le MÊME compte, l'empreinte ne protège rien
    // (elle appartient déjà à ce compte) : ce booléen est le seul verrou. La
    // réouverture visée satisfait le CHECK (`false` + `pending`) ; seul le
    // déclencheur l'arrête.
    const id = await dossierFermeDefinitivement();
    await expect(
      base.appli.query(
        `UPDATE verification_request SET final_refusal = false, state = 'pending'
          WHERE id = $1`,
        [id],
      ),
    ).rejects.toMatchObject({ code: LEVEE_PLPGSQL });
  });

  it('la fermeture définitive tient pour tous les rôles : le propriétaire est refusé lui aussi', async () => {
    const id = await dossierFermeDefinitivement();
    await expect(
      base.proprietaire.query(
        `UPDATE verification_request SET final_refusal = false, state = 'pending'
          WHERE id = $1`,
        [id],
      ),
    ).rejects.toMatchObject({ code: LEVEE_PLPGSQL });
  });
  it('Prisma lit et écrit le dossier et sa tentative', async () => {
    // Le schéma Prisma a visé une colonne `statut` qui n'existait pas (elle
    // s'appelle `state`) : ce test fait passer une vraie requête par le client
    // généré, champs mappés compris.
    const dossierCree = await base.prisma.verificationRequest.create({
      data: {
        demandeurId: await utilisateur(),
        msisdnDeclare: '0340000001',
        nomTitulaireDeclare: 'Rasoa',
        tentatives: {
          create: {
            sessionPrestataire: unique('didit'),
            flux: 'wf',
            fluxVersion: 1,
            statutPrestataire: 'Not Started',
          },
        },
      },
      include: { tentatives: true },
    });

    expect(dossierCree.statut).toBe('pending');
    expect(dossierCree.refusDefinitif).toBe(false);
    expect(dossierCree.tentatives).toHaveLength(1);
    expect(dossierCree.tentatives[0]!.prestataire).toBe('didit');
    expect(dossierCree.tentatives[0]!.avertissements).toEqual([]);
    expect(dossierCree.tentatives[0]!.luLe).toBeNull();
  });
});

describe('Données — aucun champ lu sur la pièce en base JP (invariant 1, D3)', () => {
  it("aucune colonne des tables de vérification n'évoque une donnée de la pièce", async () => {
    // Un test, pas une revue : c'est la seule façon que l'invariant survive à
    // la troisième rédaction du modèle (§12 « Données »).
    const { rows } = await base.appli.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name IN ('verification_request', 'verification_session', 'identity_fingerprint')`,
    );
    // Garde-fou : si les tables n'étaient pas visibles, le filtre ci-dessous
    // passerait sur une liste vide sans rien prouver.
    expect(rows.length).toBeGreaterThan(0);

    const suspect =
      /(first|last|full)?_?name$|birth|dob|document_number|id_number|nationality|address|url|image|photo|selfie/i;
    // Exception unique et nommée : `declared_holder_name` est ce que la
    // BOUTIQUE déclare (le titulaire du compte Mobile Money), envoyé au
    // prestataire en `expected_details` (D6). Il n'est pas lu sur la pièce ;
    // la comparaison revient seulement sous forme du booléen `name_matches`.
    const declareParLaBoutique = new Set(['verification_request.declared_holder_name']);

    const fautives = rows
      .map((r) => `${r.table_name}.${r.column_name}`)
      .filter((nom) => !declareParLaBoutique.has(nom))
      .filter((nom) => suspect.test(nom.split('.')[1]!));
    expect(fautives).toEqual([]);
  });

  it("la table `identity_document` n'existe plus (D1 : aucune pièce déposée chez JP)", async () => {
    const { rows } = await base.appli.query<{ existe: string | null }>(
      `SELECT to_regclass('identity_document')::text AS existe`,
    );
    expect(rows[0]!.existe).toBeNull();
  });
});
