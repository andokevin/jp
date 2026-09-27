/**
 * F0.11 — ce que la base garantit seule sur le cycle de vie d'un compte
 *
 * Même règle que `verification-schema.test.ts` : chaque test répond à
 * « qu'est-ce qui casse si on retire cette ligne de la migration ? ».
 * `jp_app` pour prouver le refus, le propriétaire quand le refus doit valoir
 * pour tous les rôles.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

const CHECK = '23514';
const LEVEE = 'P0001';

async function utilisateur(): Promise<string> {
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO app_user (id, email, first_name, phone)
     VALUES (gen_random_uuid(), $1, 'Rasoa', '0341234567') RETURNING id`,
    [`c-${crypto.randomUUID()}@jp.mg`],
  );
  return rows[0]!.id;
}

/** Ce que fera le service à l'anonymisation — la forme que la contrainte exige. */
const ANONYMISER = `
  UPDATE app_user SET
    status = 'deleted', email = 'supprime+' || id || '@jp.invalid',
    first_name = NULL, last_name = NULL, phone = NULL, photo_url = NULL,
    birth_date = NULL, gender = NULL, password_fingerprint = NULL,
    deactivated_at = NULL, deletion_requested_at = NULL, deleted_at = now()
  WHERE id = $1`;

describe('F0.11 — la valeur deactivated et sa date', () => {
  it('désactiver avec une date passe ; réactiver en effaçant la date passe', async () => {
    const id = await utilisateur();
    await base.appli.query(
      `UPDATE app_user SET status = 'deactivated', deactivated_at = now() WHERE id = $1`,
      [id],
    );
    await base.appli.query(
      `UPDATE app_user SET status = 'active', deactivated_at = NULL WHERE id = $1`,
      [id],
    );
  });

  it('désactivé sans date, ou actif avec une date : refusé', async () => {
    const id = await utilisateur();
    await expect(
      base.appli.query(`UPDATE app_user SET status = 'deactivated' WHERE id = $1`, [id]),
    ).rejects.toMatchObject({ code: CHECK });
    await expect(
      base.appli.query(`UPDATE app_user SET deactivated_at = now() WHERE id = $1`, [id]),
    ).rejects.toMatchObject({ code: CHECK });
  });
});

describe('F0.11 — une suppression programmée n’existe que sur un compte inactif', () => {
  it('sur un compte actif : refusé (le balayage anonymiserait un compte qui vend)', async () => {
    const id = await utilisateur();
    await expect(
      base.appli.query(`UPDATE app_user SET deletion_requested_at = now() WHERE id = $1`, [id]),
    ).rejects.toMatchObject({ code: CHECK });
  });

  it('sur un compte désactivé ou suspendu : admis', async () => {
    const a = await utilisateur();
    await base.appli.query(
      `UPDATE app_user SET status = 'deactivated', deactivated_at = now(),
         deletion_requested_at = now() WHERE id = $1`,
      [a],
    );
    const b = await utilisateur();
    await base.appli.query(
      `UPDATE app_user SET status = 'suspended', deletion_requested_at = now() WHERE id = $1`,
      [b],
    );
  });
});

describe('F0.11 — supprimé ⇒ anonyme, et définitif', () => {
  it('marquer supprimé en gardant le nom, le téléphone ou l’adresse : refusé', async () => {
    const id = await utilisateur();
    await expect(
      base.appli.query(`UPDATE app_user SET status = 'deleted', deleted_at = now() WHERE id = $1`, [
        id,
      ]),
    ).rejects.toMatchObject({ code: CHECK });
  });

  it('l’anonymisation complète passe', async () => {
    const id = await utilisateur();
    await base.appli.query(ANONYMISER, [id]);
    const { rows } = await base.appli.query(
      `SELECT email, first_name FROM app_user WHERE id = $1`,
      [id],
    );
    expect(rows[0]).toEqual({ email: `supprime+${id}@jp.invalid`, first_name: null });
  });

  it('un compte supprimé ne se modifie plus, même par le propriétaire', async () => {
    const id = await utilisateur();
    await base.appli.query(ANONYMISER, [id]);
    await expect(
      base.appli.query(`UPDATE app_user SET status = 'active', deleted_at = NULL WHERE id = $1`, [
        id,
      ]),
    ).rejects.toMatchObject({ code: LEVEE });
    await expect(
      base.proprietaire.query(`UPDATE app_user SET language = 'mg' WHERE id = $1`, [id]),
    ).rejects.toMatchObject({ code: LEVEE });
  });

  it('jp_app ne peut toujours pas supprimer la ligne (elle porte l’histoire)', async () => {
    const id = await utilisateur();
    await expect(
      base.appli.query(`DELETE FROM app_user WHERE id = $1`, [id]),
    ).rejects.toMatchObject({
      code: '42501',
    });
  });
});

describe('F0.11 — le dossier F0.6 fermé pour minorité', () => {
  async function dossierMineur(): Promise<string> {
    const u = await utilisateur();
    const { rows } = await base.appli.query<{ id: string }>(
      `INSERT INTO verification_request
         (id, requester_id, state, declared_msisdn, declared_holder_name, definitive_refusal, decision_reason)
       VALUES (gen_random_uuid(), $1, 'rejected', '0341234567', 'Rasoa', true, 'MINEUR')
       RETURNING id`,
      [u],
    );
    return rows[0]!.id;
  }

  it('l’anonymisation peut effacer le numéro et le nom déclarés', async () => {
    const id = await dossierMineur();
    const r = await base.appli.query(
      `UPDATE verification_request SET declared_msisdn = NULL, declared_holder_name = NULL WHERE id = $1`,
      [id],
    );
    expect(r.rowCount).toBe(1);
  });

  it('mais rien d’autre : rouvrir le dossier reste refusé (R-V6)', async () => {
    const id = await dossierMineur();
    await expect(
      base.appli.query(
        `UPDATE verification_request SET declared_msisdn = NULL, declared_holder_name = NULL,
           definitive_refusal = false, state = 'pending' WHERE id = $1`,
        [id],
      ),
    ).rejects.toMatchObject({ code: LEVEE });
    await expect(
      base.appli.query(`UPDATE verification_request SET decision_reason = NULL WHERE id = $1`, [
        id,
      ]),
    ).rejects.toMatchObject({ code: LEVEE });
  });
});

describe('F0.11 — la cagnotte se lit par Prisma (@map rétabli)', () => {
  it('Prisma lit wallet.balance', async () => {
    const id = await utilisateur();
    await base.appli.query(`INSERT INTO wallet (user_id, balance) VALUES ($1, 4500)`, [id]);
    const w = await base.prisma.wallet.findUniqueOrThrow({ where: { userId: id } });
    expect(w.solde).toBe(4500);
  });
});
