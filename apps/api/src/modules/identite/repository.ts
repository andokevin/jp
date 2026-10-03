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
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';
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

// ═══════════════════════════════════════════════════════════════════════════
// F0.6 — vérification boutique
//
// `Tx` accepte le client ou une transaction : les écritures d'une décision
// vont ensemble (§6.3), les lectures n'en ont pas besoin.
// ═══════════════════════════════════════════════════════════════════════════

type Tx = PrismaClient | Prisma.TransactionClient;

/** Les statuts qui ne seront plus relus : la tentative est close sans verdict. */
export const STATUTS_CLOS = ['Expired', 'Kyc Expired'] as const;

export const depotVerification = {
  /** La boutique dont l'utilisateur est PROPRIÉTAIRE (RG-1) — un compte, une boutique. */
  async boutiqueDuProprietaire(db: Tx, userId: string) {
    return db.shop.findFirst({
      where: { userId, deletedAt: null },
      select: { id: true, verificationStatus: true },
    });
  },

  /** Le dossier le plus récent, avec sa dernière tentative. */
  async dernierDossier(db: Tx, userId: string) {
    return db.verificationRequest.findFirst({
      where: { demandeurId: userId },
      orderBy: { creeLe: 'desc' },
      include: { tentatives: { orderBy: { creeLe: 'desc' }, take: 1 } },
    });
  },

  async creerDossier(db: Tx, p: { userId: string; msisdn: string; nomTitulaire: string }) {
    return db.verificationRequest.create({
      data: {
        demandeurId: p.userId,
        statut: 'in_progress',
        msisdnDeclare: p.msisdn,
        nomTitulaireDeclare: p.nomTitulaire,
      },
    });
  },

  /**
   * Rouvre un dossier refusé (réparable) pour une tentative nouvelle. Les
   * valeurs déclarées ne sont remplacées que si on les fournit : c'est ainsi
   * qu'une faute de frappe sur le nom se corrige (motif `NOM_MOBILE_MONEY_DIFFERENT`).
   */
  async rouvrirDossier(
    db: Tx,
    id: string,
    declare?: { readonly msisdn: string; readonly nomTitulaire: string },
  ) {
    return db.verificationRequest.update({
      where: { id },
      data: {
        statut: 'in_progress',
        motifDecision: null,
        ...(declare
          ? { msisdnDeclare: declare.msisdn, nomTitulaireDeclare: declare.nomTitulaire }
          : {}),
      },
    });
  },

  /** La tentative d'un identifiant de session prestataire — la clé d'idempotence. */
  async tentativeParSession(db: Tx, sessionPrestataire: string) {
    return db.verificationSession.findUnique({
      where: { sessionPrestataire },
      include: { dossier: true },
    });
  },

  async creerTentative(
    db: Tx,
    p: {
      dossierId: string;
      sessionId: string;
      statut: string;
      fluxId: string;
      fluxVersion: number;
    },
  ) {
    return db.verificationSession.create({
      data: {
        dossierId: p.dossierId,
        sessionPrestataire: p.sessionId,
        statutPrestataire: p.statut,
        flux: p.fluxId,
        fluxVersion: p.fluxVersion,
      },
    });
  },

  /**
   * Une transition INTERMÉDIAIRE (`In Progress`, `In Review`, `Expired`…).
   * `decideLe: null` dans le `where` : c'est le contrat posé par la base
   * (spec §3.6) — sur une tentative décidée, zéro ligne, et pas d'exception.
   */
  async noterStatut(db: Tx, sessionPrestataire: string, statut: string, maintenant: Date) {
    const r = await db.verificationSession.updateMany({
      where: { sessionPrestataire, decideLe: null },
      data: { statutPrestataire: statut, luLe: maintenant },
    });
    return r.count;
  },

  /**
   * Le compare-and-swap de la décision (§6.3). Rend le nombre de lignes
   * touchées : 1, la transition est à nous ; 0, quelqu'un est passé avant.
   */
  async decider(
    db: Tx,
    sessionPrestataire: string,
    data: {
      statut: string;
      pieceOk: boolean | null;
      vivaciteOk: boolean | null;
      visageOk: boolean | null;
      amlOk: boolean | null;
      majeur: boolean | null;
      nomConcordant: boolean | null;
      avertissements: string[];
      motif: string | null;
      maintenant: Date;
    },
  ) {
    const r = await db.verificationSession.updateMany({
      where: { sessionPrestataire, decideLe: null },
      data: {
        statutPrestataire: data.statut,
        pieceOk: data.pieceOk,
        vivaciteOk: data.vivaciteOk,
        visageOk: data.visageOk,
        amlOk: data.amlOk,
        majeur: data.majeur,
        nomConcordant: data.nomConcordant,
        avertissements: data.avertissements,
        motif: data.motif,
        luLe: data.maintenant,
        decideLe: data.maintenant,
      },
    });
    return r.count;
  },

  async proprietaireEmpreinte(db: Tx, empreinte: string) {
    const e = await db.identityFingerprint.findUnique({
      where: { empreinte },
      select: { userId: true },
    });
    return e?.userId ?? null;
  },

  /**
   * Ajout seul : `jp_app` n'a ni UPDATE ni DELETE sur cette table.
   *
   * **Pas de `skipDuplicates`**, exprès : deux comptes approuvés au même
   * instant avec la même pièce se disputent la clé primaire. Le perdant doit
   * VOIR le conflit — sa transaction échoue, le travail est rejoué, et au
   * second passage l'empreinte appartient à l'autre : refus `PIECE_DEJA_UTILISEE`.
   * Un conflit avalé laisserait deux boutiques vérifiées sur une seule CIN.
   */
  async poserEmpreinte(db: Tx, empreinte: string, userId: string) {
    await db.identityFingerprint.create({ data: { empreinte, userId } });
  },

  /** La dernière tentative d'un dossier — seule elle peut conclure un refus. */
  async derniereTentative(db: Tx, dossierId: string) {
    return db.verificationSession.findFirst({
      where: { dossierId },
      orderBy: { creeLe: 'desc' },
      select: { id: true },
    });
  },

  async dossier(db: Tx, id: string) {
    return db.verificationRequest.findUnique({ where: { id } });
  },

  /**
   * Sérialise les dépôts d'UN utilisateur, le temps de la transaction. Sans
   * lui, deux appuis rapprochés sur « Commencer » créent deux dossiers.
   * Verrou consultatif : rien n'est écrit, il tombe au COMMIT.
   */
  async verrouillerUtilisateur(db: Prisma.TransactionClient, userId: string) {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
  },

  async conclureDossier(
    db: Tx,
    id: string,
    p: { accepte: boolean; motif: string | null; refusDefinitif: boolean },
  ) {
    return db.verificationRequest.update({
      where: { id },
      data: {
        statut: p.accepte ? 'accepted' : 'rejected',
        motifDecision: p.motif,
        refusDefinitif: p.refusDefinitif,
      },
    });
  },

  async statutBoutique(
    db: Tx,
    userId: string,
    statut: 'pending' | 'verified' | 'rejected',
    msisdn?: string | null,
  ) {
    await db.shop.updateMany({
      where: { userId, deletedAt: null },
      data: {
        verificationStatus: statut,
        // Le numéro devient celui de la boutique À L'APPROBATION, jamais avant (RG-6).
        ...(statut === 'verified' && msisdn ? { mobileMoneyMsisdn: msisdn } : {}),
      },
    });
  },

  /**
   * Les tentatives que la réconciliation relit (§7) : non décidées, non closes,
   * créées il y a plus de quinze minutes, pas relues depuis dix.
   */
  async tentativesARelire(db: Tx, maintenant: Date, limite = 100) {
    return db.verificationSession.findMany({
      where: {
        decideLe: null,
        statutPrestataire: { notIn: [...STATUTS_CLOS] },
        creeLe: { lt: new Date(maintenant.getTime() - 15 * 60_000) },
        OR: [{ luLe: null }, { luLe: { lt: new Date(maintenant.getTime() - 10 * 60_000) } }],
      },
      orderBy: { creeLe: 'asc' },
      take: limite,
      select: { sessionPrestataire: true },
    });
  },

  /** Clôt en `Expired` les tentatives non finales de plus de trente jours (§7, purge). */
  async purger(db: Tx, maintenant: Date) {
    const r = await db.verificationSession.updateMany({
      where: {
        decideLe: null,
        statutPrestataire: { notIn: [...STATUTS_CLOS] },
        creeLe: { lt: new Date(maintenant.getTime() - 30 * 24 * 3_600_000) },
      },
      data: { statutPrestataire: 'Expired', luLe: maintenant },
    });
    return r.count;
  },
} as const;
