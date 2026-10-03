/**
 * verification-bdd.test.ts — les garanties de la base pour F0.6
 *
 * Même règle que `attributs.test.ts` : chaque test répond à « qu'est-ce qui
 * casse si on retire cette ligne de la migration ? ». Les garanties testées ici
 * sont celles que Prisma ne sait pas écrire — CHECK, index partiel, REVOKE —
 * donc celles qu'aucune relecture du schéma ne montre.
 *
 * Spécification : docs/specs/F0.6-verification-technique.md §2 et §3.
 */
import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

/** Codes SQLSTATE — voir la table des erreurs PostgreSQL. */
const DROITS_REFUSES = '42501';
const DOUBLON = '23505';
const CHECK_VIOLE = '23514';
/**
 * `ON DELETE RESTRICT` lève `restrict_violation` (23001), et non
 * `foreign_key_violation` (23503) — ce dernier est celui de `NO ACTION`.
 */
const SUPPRESSION_RESTREINTE = '23001';
const TABLE_INCONNUE = '42P01';

let compteur = 0;
function unique(prefixe: string): string {
  compteur += 1;
  return `${prefixe}-${Date.now()}-${compteur}`;
}

/** Une empreinte de la forme attendue : HMAC-SHA256 en hexadécimal (D4). */
function empreinte(numeroPiece = unique('cin')): string {
  return createHmac('sha256', 'cle-de-test').update(`MDG|${numeroPiece}`).digest('hex');
}

async function creerUtilisateur(): Promise<string> {
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`,
    [`${unique('u')}@jp.mg`],
  );
  return rows[0]!.id;
}

async function creerDossier(): Promise<string> {
  const demandeur = await creerUtilisateur();
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO verification_request (id, requester_id, declared_msisdn, declared_holder_name)
     VALUES (gen_random_uuid(), $1, '0340000000', 'Rasoa') RETURNING id`,
    [demandeur],
  );
  return rows[0]!.id;
}

async function creerTentative(dossier: string, statut: string, client = base.appli) {
  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO verification_session
       (id, request_id, provider_session_id, workflow_id, workflow_version, provider_status)
     VALUES (gen_random_uuid(), $1, $2, 'flux-kyc', 1, $3) RETURNING id`,
    [dossier, unique('didit'), statut],
  );
  return rows[0]!.id;
}

async function poserEmpreinte(userId: string, valeur: string) {
  return base.appli.query(
    `INSERT INTO identity_fingerprint (fingerprint, user_id) VALUES ($1, $2)`,
    [valeur, userId],
  );
}

describe('identity_fingerprint — une pièce, un compte (invariant 4, D4)', () => {
  it('une empreinte se pose une fois', async () => {
    const moi = await creerUtilisateur();
    const { rowCount } = await poserEmpreinte(moi, empreinte());
    expect(rowCount).toBe(1);
  });

  it('la même pièce sous un second compte est refusée', async () => {
    const piece = empreinte();
    await poserEmpreinte(await creerUtilisateur(), piece);
    await expect(poserEmpreinte(await creerUtilisateur(), piece)).rejects.toMatchObject({
      code: DOUBLON,
    });
  });

  it('un numéro de pièce EN CLAIR est refusé par la base (D3)', async () => {
    // Le scénario : un développeur oublie le HMAC et écrit le numéro tel quel.
    // C'est la base qui dit non, pas la relecture de code.
    const moi = await creerUtilisateur();
    await expect(poserEmpreinte(moi, '101211123456')).rejects.toMatchObject({
      code: CHECK_VIOLE,
    });
  });

  it('une empreinte en majuscules ou tronquée est refusée', async () => {
    // Deux écritures d'une même empreinte ne doivent pas coexister : une en
    // majuscules contournerait la clé primaire.
    const moi = await creerUtilisateur();
    const valeur = empreinte();
    await expect(poserEmpreinte(moi, valeur.toUpperCase())).rejects.toMatchObject({
      code: CHECK_VIOLE,
    });
    await expect(poserEmpreinte(moi, valeur.slice(0, 63))).rejects.toMatchObject({
      code: CHECK_VIOLE,
    });
  });

  it('jp_app ne peut ni MODIFIER ni EFFACER une empreinte (R-V6)', async () => {
    const moi = await creerUtilisateur();
    const autre = await creerUtilisateur();
    const piece = empreinte();
    await poserEmpreinte(moi, piece);

    // Effacer l'empreinte, ou la rattacher à un autre compte : dans les deux
    // cas, un mineur refusé pourrait redéposer la même pièce et passer.
    await expect(
      base.appli.query(`DELETE FROM identity_fingerprint WHERE fingerprint = $1`, [piece]),
    ).rejects.toMatchObject({ code: DROITS_REFUSES });
    await expect(
      base.appli.query(`UPDATE identity_fingerprint SET user_id = $2 WHERE fingerprint = $1`, [
        piece,
        autre,
      ]),
    ).rejects.toMatchObject({ code: DROITS_REFUSES });

    // Contre-épreuve : c'est bien le RÔLE qui refuse, pas la requête.
    await expect(
      base.proprietaire.query(
        `UPDATE identity_fingerprint SET user_id = $2 WHERE fingerprint = $1`,
        [piece, autre],
      ),
    ).resolves.toMatchObject({ rowCount: 1 });
  });

  it('un compte qui porte une empreinte ne peut pas être effacé (RESTRICT)', async () => {
    const moi = await creerUtilisateur();
    await poserEmpreinte(moi, empreinte());
    await expect(
      base.proprietaire.query(`DELETE FROM app_user WHERE id = $1`, [moi]),
    ).rejects.toMatchObject({ code: SUPPRESSION_RESTREINTE });
  });
});

describe('verification_session — la tentative', () => {
  it('une seule tentative APPROUVÉE par dossier (invariant 2)', async () => {
    // Deux travailleurs qui promeuvent la même boutique en parallèle : le
    // second se heurte à l'index partiel.
    const dossier = await creerDossier();
    await creerTentative(dossier, 'Approved');
    await expect(creerTentative(dossier, 'Approved')).rejects.toMatchObject({ code: DOUBLON });
  });

  it('le verrou vaut aussi pour une tentative qui DEVIENT approuvée', async () => {
    const dossier = await creerDossier();
    await creerTentative(dossier, 'Approved');
    const seconde = await creerTentative(dossier, 'In Progress');
    await expect(
      base.appli.query(
        `UPDATE verification_session SET provider_status = 'Approved', decided_at = now()
          WHERE id = $1`,
        [seconde],
      ),
    ).rejects.toMatchObject({ code: DOUBLON });
  });

  it('les refus et les expirations, eux, s’empilent', async () => {
    // Index PARTIEL : sans le WHERE, la seconde tentative après un refus
    // serait refusée — et une boutique refusée ne pourrait jamais réessayer.
    const dossier = await creerDossier();
    await creerTentative(dossier, 'Declined');
    await creerTentative(dossier, 'Expired');
    await creerTentative(dossier, 'Declined');
    const id = await creerTentative(dossier, 'Approved');
    expect(id).toBeTruthy();
  });

  it('deux dossiers distincts ont chacun leur tentative approuvée', async () => {
    await creerTentative(await creerDossier(), 'Approved');
    await creerTentative(await creerDossier(), 'Approved');
  });

  it('un même session_id prestataire ne crée pas deux tentatives (idempotence)', async () => {
    const dossier = await creerDossier();
    const insertion = `INSERT INTO verification_session
         (id, request_id, provider_session_id, workflow_id, workflow_version, provider_status)
       VALUES (gen_random_uuid(), $1, 'session-rejouee', 'flux-kyc', 1, 'Not Started')`;
    await base.appli.query(insertion, [dossier]);
    await expect(base.appli.query(insertion, [dossier])).rejects.toMatchObject({ code: DOUBLON });
  });

  it('un statut prestataire inconnu est accepté (D10)', async () => {
    // Un statut inventé un mardi matin par le prestataire ne doit pas fermer
    // les dépôts : la base n'impose pas de vocabulaire.
    const id = await creerTentative(await creerDossier(), 'Statut Inconnu Demain');
    expect(id).toBeTruthy();
  });

  it('une version de flux nulle ou négative est refusée', async () => {
    const dossier = await creerDossier();
    await expect(
      base.appli.query(
        `INSERT INTO verification_session
           (id, request_id, provider_session_id, workflow_id, workflow_version, provider_status)
         VALUES (gen_random_uuid(), $1, $2, 'flux-kyc', 0, 'Not Started')`,
        [dossier, unique('didit')],
      ),
    ).rejects.toMatchObject({ code: CHECK_VIOLE });
  });

  it('jp_app peut écrire un verdict, mais pas EFFACER une tentative', async () => {
    const id = await creerTentative(await creerDossier(), 'In Progress');

    await expect(
      base.appli.query(
        `UPDATE verification_session SET document_ok = true, liveness_ok = true WHERE id = $1`,
        [id],
      ),
    ).resolves.toMatchObject({ rowCount: 1 });

    await expect(
      base.appli.query(`DELETE FROM verification_session WHERE id = $1`, [id]),
    ).rejects.toMatchObject({ code: DROITS_REFUSES });

    // Contre-épreuve.
    await expect(
      base.proprietaire.query(`DELETE FROM verification_session WHERE id = $1`, [id]),
    ).resolves.toMatchObject({ rowCount: 1 });
  });

  it('un dossier qui porte une tentative ne peut pas être effacé (RESTRICT)', async () => {
    const dossier = await creerDossier();
    await creerTentative(dossier, 'In Progress');
    await expect(
      base.proprietaire.query(`DELETE FROM verification_request WHERE id = $1`, [dossier]),
    ).rejects.toMatchObject({ code: SUPPRESSION_RESTREINTE });
  });

  it('warnings vaut un tableau vide par défaut', async () => {
    const id = await creerTentative(await creerDossier(), 'Not Started');
    const { rows } = await base.appli.query<{ warnings: string[] }>(
      `SELECT warnings FROM verification_session WHERE id = $1`,
      [id],
    );
    expect(rows[0]!.warnings).toEqual([]);
  });
});

describe('verification_request — le dossier', () => {
  it('un refus définitif sur un dossier non refusé est impossible (R-V6)', async () => {
    const dossier = await creerDossier();
    await expect(
      base.appli.query(`UPDATE verification_request SET final_refusal = true WHERE id = $1`, [
        dossier,
      ]),
    ).rejects.toMatchObject({ code: CHECK_VIOLE });
  });

  it('un refus définitif se pose avec le refus, dans la même écriture', async () => {
    const dossier = await creerDossier();
    await expect(
      base.appli.query(
        `UPDATE verification_request
            SET state = 'rejected', final_refusal = true, decided_at = now()
          WHERE id = $1`,
        [dossier],
      ),
    ).resolves.toMatchObject({ rowCount: 1 });
  });

  it('Prisma lit et écrit le dossier et sa tentative', async () => {
    // Le schéma Prisma visait une colonne `statut` qui n'existait pas : la
    // colonne s'appelle `state` depuis l'anglicisation. Ce test fait passer
    // une vraie requête par le client généré.
    const demandeur = await creerUtilisateur();
    const dossier = await base.prisma.verificationRequest.create({
      data: {
        demandeurId: demandeur,
        msisdnDeclare: '0340000001',
        nomTitulaireDeclare: 'Rasoa',
        tentatives: {
          create: {
            sessionPrestataire: unique('didit'),
            flux: 'flux-kyc',
            fluxVersion: 1,
            statutPrestataire: 'Not Started',
          },
        },
      },
      include: { tentatives: true },
    });

    expect(dossier.statut).toBe('pending');
    expect(dossier.refusDefinitif).toBe(false);
    expect(dossier.tentatives).toHaveLength(1);
    expect(dossier.tentatives[0]!.prestataire).toBe('didit');
    expect(dossier.tentatives[0]!.avertissements).toEqual([]);
  });
});

describe('identity_document — supprimée (D1)', () => {
  it("la table n'existe plus", async () => {
    await expect(base.proprietaire.query(`SELECT 1 FROM identity_document`)).rejects.toMatchObject({
      code: TABLE_INCONNUE,
    });
  });
});
