/**
 * Shared test fixtures for the identite module.
 *
 * Two test files (identite-service.test.ts and identite-routes.test.ts)
 * need the same primitives : a fresh email per test, the SHA-256 hash the
 * service uses internally, a minimal user creation helper, and a way to
 * drop an OTP straight into the database without going through
 * service.demanderCode (see the discussion in identite-service.test.ts).
 *
 * These helpers live here rather than in `src/` because they belong to the
 * TEST contract of the service — the shape of `codeHash`, the format of
 * the OTP row — not to the service itself. A future migration to Argon2id
 * would break these tests intentionally.
 */
import { createHash } from 'node:crypto';
import type { PrismaClient } from '../src/genere/prisma/client.js';
import { ouvrirSession, type SecretsSession } from '../src/plateforme/auth.js';

/**
 * A fresh email per call. Tests share one database across the whole file,
 * so they must not collide on unique constraints ; UUIDs give a global-
 * per-run guarantee. The `prefix` argument helps read tests output — a
 * failing test in `identite-service` shows `svc-…@jp.test`, in `identite-
 * routes` shows `route-…@jp.test`, so you can tell them apart at a glance.
 */
export function unEmailNeuf(prefix = 'test'): string {
  return `${prefix}-${crypto.randomUUID()}@jp.test`;
}

/**
 * Reproduce the service's private SHA-256. Intentionally duplicated : if
 * the service migrates to Argon2id, these tests SHOULD break — because
 * anyone who prepared their own hashes (bulk import scripts, admin tools)
 * would break too. That break is the test doing its job.
 */
export function hashOtp(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

/**
 * Minimal user row — no password, no profile. Enough for `demanderCode`
 * and `verifierCode` to branch on "exists / does not exist".
 *
 * Rend la ligne créée : F0.2 en a besoin pour ouvrir une session dessus. Les
 * appelants F0.1 qui ignorent le retour continuent de fonctionner tels quels.
 */
export async function creerUtilisateur(prisma: PrismaClient, email: string) {
  return prisma.user.create({ data: { email } });
}

/**
 * Insert a ready-to-verify OTP directly. Returns the row id so callers
 * that need to mutate the row further (e.g. pre-set `attempts` for a
 * ceiling test) can address it precisely. Callers that don't need the id
 * simply ignore the returned value.
 *
 * `expiresAt` defaults to +5 minutes ; callers that want to simulate an
 * expired OTP pass a date in the past.
 */
export async function poserOtp(
  prisma: PrismaClient,
  email: string,
  code: string,
  expiresAt: Date = new Date(Date.now() + 5 * 60_000),
): Promise<string> {
  // Le code posé doit être le DERNIER de sa clé : c'est lui que `verifierCode`
  // lit (`createdAt` décroissant). Un code émis par le service dans la même
  // milliseconde ferait égalité, et l'ordre deviendrait aléatoire — le test
  // B2 de F0.15 échouait ainsi une fois sur quelques-unes en CI.
  const precedent = await prisma.otpCode.findFirst({
    where: { email },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  });
  const createdAt = new Date(Math.max(Date.now(), (precedent?.createdAt.getTime() ?? 0) + 1));
  const otp = await prisma.otpCode.create({
    data: { email, codeHash: hashOtp(code), expiresAt, createdAt },
  });
  return otp.id;
}

/**
 * Ouvre une session complète par le chemin réel — F0.2.
 *
 * Passe par `ouvrirSession` de la plateforme plutôt que d'insérer une ligne à
 * la main : une session fabriquée en SQL n'aurait ni `absoluteExpiresAt` ni
 * jeton d'accès, et les tests passeraient en éprouvant autre chose que le code.
 */
export async function ouvrirUneSession(
  prisma: PrismaClient,
  userId: string,
  device?: string,
): Promise<SecretsSession> {
  return ouvrirSession(prisma, { userId, ...(device !== undefined ? { device } : {}) });
}

/** L'en-tête d'authentification, écrit une fois. */
export function enTeteBearer(jetonAcces: string): Record<string, string> {
  return { authorization: `Bearer ${jetonAcces}` };
}
