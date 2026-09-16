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
  /**
   * Les sessions VIVANTES d'un compte — l'écran « Appareils connectés ».
   *
   * Vivante = ni révoquée, ni expirée. Une session coupée ne doit pas
   * réapparaître dans la liste : il n'existe aucune opération inverse à une
   * révocation *(RG-9)*.
   *
   * `ipAddress` n'est PAS sélectionnée. Ce n'est pas un oubli : la colonne
   * existe pour l'audit et ne doit jamais sortir *(RG-7)*. Ne pas la lire est
   * plus sûr que de la lire et l'oublier en chemin.
   */
  async listerSessionsVivantes(db: PrismaClient, userId: string) {
    return db.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, device: true, lastUsedAt: true, createdAt: true, expiresAt: true },
    });
  },

  // ═════════════════════════════════════════════════════════════════════════
  // F0.2 — le reste des requêtes de session vit dans `plateforme/auth.ts`
  //
  // La rotation, l'émission d'un jeton d'accès et la révocation sont de la
  // PLATEFORME : `verifierJeton` les partage, et elle est appelée par le hook
  // global de toute requête. Les séparer mettrait les mêmes invariants — format
  // du jeton, empreinte, génération, grâce — de part et d'autre d'un mur
  // qu'ESLint interdit de franchir.
  //
  // Ce dépôt ne porte donc que la LECTURE propre au module : la liste des
  // appareils, qui est un besoin d'écran et non de mécanique.
  // ═════════════════════════════════════════════════════════════════════════
} as const;
