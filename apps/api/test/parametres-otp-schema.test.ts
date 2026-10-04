/** F0.14 — les plafonds OTP dans `setting`, et l'index du dernier code actif */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auth } from '@jp/contracts';
import { CLES_PARAMETRES_OTP } from '../src/modules/identite/parametres-otp.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

describe('F0.14 — setting', () => {
  it('les six seuils existent, aux valeurs du contrat — lus par Prisma', async () => {
    // Lire par Prisma éprouve aussi la correction du modèle (`@map("key")`,
    // `@map("value")`) : avant F0.14, cette lecture échouait.
    const lignes = await base.prisma.setting.findMany({
      where: { cle: { in: Object.values(CLES_PARAMETRES_OTP) } },
    });
    const valeur = Object.fromEntries(lignes.map((l) => [l.cle, l.valeur]));
    expect(valeur).toEqual({
      otp_ttl_s: String(auth.OTP_TTL_SECONDS),
      otp_max_par_minute: String(auth.OTP_RATE_LIMITS.perMinute),
      otp_max_par_heure: String(auth.OTP_RATE_LIMITS.perHour),
      otp_max_par_jour: String(auth.OTP_RATE_LIMITS.perDay),
      otp_max_par_ip_10min: String(auth.OTP_RATE_LIMITS.perIp10Min),
      otp_max_tentatives: String(auth.OTP_MAX_ATTEMPTS),
    });
  });

  it.each(['0', '-1', 'abc', '1.5', '1234567'])('un seuil OTP « %s » est refusé', async (v) => {
    await expect(
      base.proprietaire.query(`UPDATE setting SET value = $1 WHERE key = 'otp_max_par_heure'`, [v]),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('les autres paramètres ne sont pas contraints par la règle OTP', async () => {
    await base.proprietaire.query(
      `INSERT INTO setting (key, value, type, description) VALUES ('essai_texte', 'abc', 'text', 'essai')`,
    );
  });
});

describe('F0.14 — otp_code', () => {
  it('l’index partiel du dernier code actif existe', async () => {
    const { rows } = await base.appli.query<{ indexdef: string }>(
      `SELECT indexdef FROM pg_indexes WHERE indexname = 'otp_code_dernier_actif_idx'`,
    );
    expect(rows[0]?.indexdef).toMatch(/\(email, created_at DESC\) WHERE \(consumed_at IS NULL\)/);
  });
});
