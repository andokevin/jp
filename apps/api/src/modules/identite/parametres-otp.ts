/**
 * F0.14 (D4, R-O1) — les plafonds OTP, lus dans `setting`, repli sur le
 * contrat, gardés 60 s en mémoire.
 */
import type { PrismaClient } from '../../genere/prisma/client.js';
import type { RegleNommee } from '../../plateforme/debit.js';

export interface ParametresOtp {
  readonly ttlS: number;
  readonly maxParMinute: number;
  readonly maxParHeure: number;
  readonly maxParJour: number;
  readonly maxParIp10min: number;
  readonly maxTentatives: number;
}

/** Les clés de `setting` — les noms du mini-plan (§3). */
export const CLES_PARAMETRES_OTP = {
  ttlS: 'otp_ttl_s',
  maxParMinute: 'otp_max_par_minute',
  maxParHeure: 'otp_max_par_heure',
  maxParJour: 'otp_max_par_jour',
  maxParIp10min: 'otp_max_par_ip_10min',
  maxTentatives: 'otp_max_tentatives',
} as const satisfies Record<keyof ParametresOtp, string>;

export async function parametresOtp(
  _db: PrismaClient,
  _maintenant: number = Date.now(),
): Promise<ParametresOtp> {
  throw new Error('F0.14 — paramètres OTP : issue #33');
}

/** RD-2 — les quatre règles, dans l'ordre IP → jour → heure → minute. */
export function reglesOtp(_p: ParametresOtp, _email: string, _ip: string): readonly RegleNommee[] {
  throw new Error('F0.14 — règles OTP : issue #33');
}

/** RD-5 — l'empreinte d'une adresse, pour les clés du limiteur. */
export function empreinteAdresse(_email: string): string {
  throw new Error('F0.14 — empreinte : issue #33');
}
