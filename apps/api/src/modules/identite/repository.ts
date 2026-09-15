/**
 * Identite — accès aux données
 *
 * Les seules requêtes SQL du domaine. **Interne au module** : aucun autre
 * module n'a le droit d'importer ce fichier, la règle est appliquée par
 * ESLint.
 *
 * Contrat API et tables Prisma parlent maintenant le même vocabulaire
 * (anglais). Le mapping v2↔fr introduit à l'étape 1b-① est enlevé : le
 * schéma Zod `VerifyOtpSchema` s'accorde directement avec `UserCreateInput`.
 */
import type { PrismaClient } from '../../genere/prisma/client.js';
import type { auth } from '@jp/contracts';

export const depot = {
  /** Cherche un utilisateur par email. */
  async trouverParEmail(db: PrismaClient, email: string) {
    return db.user.findUnique({ where: { email } });
  },

  /** Crée un utilisateur complet + son profil acheteur (si nécessaire). */
  async creerUtilisateur(
    db: PrismaClient,
    params: auth.VerifyOtpSchema & { passwordFingerprint?: string | null },
  ) {
    return db.user.create({
      data: {
        email: params.email,
        ...(params.passwordFingerprint ? { passwordFingerprint: params.passwordFingerprint } : {}),
        ...(params.firstName ? { firstName: params.firstName } : {}),
        ...(params.lastName ? { lastName: params.lastName } : {}),
        ...(params.gender ? { gender: params.gender as never } : {}),
        ...(params.language ? { language: params.language } : {}),
        ...(params.birthDate ? { birthDate: params.birthDate } : {}),
        ...(params.phone ? { phone: params.phone } : {}),
        ...(params.photoUrl ? { photoUrl: params.photoUrl } : {}),
        ...(params.clothingPreferences && params.clothingPreferences.length > 0
          ? {
              buyerProfile: {
                create: {
                  clothingPreferences: params.clothingPreferences,
                },
              },
            }
          : {}),
      },
    });
  },

  /** Met à jour le profil acheteur (si les préférences arrivent après l'inscription). */
  async mettreAJourProfilAcheteur(db: PrismaClient, userId: string, clothingPreferences: string[]) {
    return db.buyerProfile.upsert({
      where: { userId },
      create: { userId, clothingPreferences },
      update: { clothingPreferences },
    });
  },

  /** Met à jour le mot de passe d'un utilisateur. */
  async definirMotDePasse(db: PrismaClient, userId: string, passwordFingerprint: string) {
    return db.user.update({
      where: { id: userId },
      data: { passwordFingerprint, passwordUpdatedAt: new Date() },
    });
  },

  /**
   * Met à jour les champs de profil fournis. Les champs absents ne sont PAS
   * touchés — c'est la sémantique de PATCH, et c'est ce qui permet d'envoyer
   * le seul prénom sans effacer le téléphone.
   */
  async mettreAJourProfil(db: PrismaClient, userId: string, champs: auth.UpdateProfileSchema) {
    return db.user.update({
      where: { id: userId },
      data: {
        ...(champs.firstName !== undefined ? { firstName: champs.firstName } : {}),
        ...(champs.lastName !== undefined ? { lastName: champs.lastName } : {}),
        ...(champs.phone !== undefined ? { phone: champs.phone } : {}),
        ...(champs.photoUrl !== undefined ? { photoUrl: champs.photoUrl } : {}),
        ...(champs.language !== undefined ? { language: champs.language } : {}),
        ...(champs.gender !== undefined ? { gender: champs.gender as never } : {}),
        ...(champs.birthDate !== undefined ? { birthDate: champs.birthDate } : {}),
      },
    });
  },

  /** Enregistre un code OTP haché. */
  async enregistrerCodeOtp(db: PrismaClient, email: string, codeHash: string, expiresAt: Date) {
    return db.otpCode.create({
      data: { email, codeHash, expiresAt },
    });
  },

  /** Récupère le dernier OTP actif pour un email. */
  async trouverDernierOtp(db: PrismaClient, email: string) {
    return db.otpCode.findFirst({
      where: { email, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
  },

  /** Incrémente le compteur de tentatives d'un OTP. */
  async incrementerTentativeOtp(db: PrismaClient, id: string) {
    return db.otpCode.update({
      where: { id },
      data: { attempts: { increment: 1 } },
    });
  },

  /** Marque l'OTP comme consommé après vérification réussie. */
  async consommerOtp(db: PrismaClient, id: string) {
    return db.otpCode.update({
      where: { id },
      data: { consumedAt: new Date() },
    });
  },
  // ═════════════════════════════════════════════════════════════════════════
  // F0.2 — RIEN ICI, ET C'EST VOLONTAIRE
  //
  // Les requêtes de session arrivent à l'étape `bdd`, après la migration M1.
  // Écrire ne serait-ce qu'une signature qui touche `db.accessToken` ou
  // `session.generation` ferait échouer `tsc` : le client Prisma est généré
  // depuis le schéma, et ces champs n'existent pas encore.
  //
  // Ce que M1 ouvrira, pour que l'étape `bdd` n'ait pas à relire la spéc :
  //   · trouverSessionParEmpreinteSecret  — la clé de recherche du rafraîchissement
  //   · tenterRotation                    — l'UPDATE conditionnel de §6.2, LE cœur
  //   · relireSessionApresEchec           — l'arbitrage des quatre issues de §5.5
  //   · listerSessionsVivantes            — l'écran « Appareils connectés »
  //   · creerJetonAcces / purgerJetonsExpires — la table `access_token` et §7
  // ═════════════════════════════════════════════════════════════════════════
} as const;
