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
  /**
   * F13.7 — la version des conditions acceptée. N'écrit que si elle change :
   * rend `true` quand une acceptation nouvelle est enregistrée.
   */
  async accepterConditions(db: PrismaClient, userId: string, version: string, quand: Date) {
    const n = await db.$executeRaw`
      UPDATE app_user SET terms_version = ${version}, terms_accepted_at = ${quand}
       WHERE id = ${userId}::uuid AND terms_version IS DISTINCT FROM ${version}`;
    return n > 0;
  },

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
    // F0.16 (RT-5) — un AUTRE numéro n'est plus vérifié. Le même, redonné,
    // garde sa vérification : relu avant l'écriture.
    //
    // Revue : lu SOUS VERROU, dans la transaction de l'écriture. Sans lui, une
    // vérification d'un autre numéro glissée entre la lecture et l'écriture
    // laissait passer pour vérifié un numéro qui ne l'a jamais été.
    return db.$transaction(async (tx) => {
      let effacerVerification = false;
      if (champs.phone !== undefined) {
        const lignes = await tx.$queryRaw<{ phone: string | null }[]>`
          SELECT phone FROM app_user WHERE id = ${userId}::uuid FOR UPDATE`;
        effacerVerification = lignes[0]?.phone !== champs.phone;
      }
      return tx.user.update({
        where: { id: userId },
        data: {
          ...(effacerVerification ? { phoneVerifiedAt: null } : {}),
          ...(champs.firstName !== undefined ? { firstName: champs.firstName } : {}),
          ...(champs.lastName !== undefined ? { lastName: champs.lastName } : {}),
          ...(champs.phone !== undefined ? { phone: champs.phone } : {}),
          ...(champs.photoUrl !== undefined ? { photoUrl: champs.photoUrl } : {}),
          ...(champs.language !== undefined ? { language: champs.language } : {}),
          ...(champs.gender !== undefined ? { gender: champs.gender as never } : {}),
          ...(champs.birthDate !== undefined ? { birthDate: champs.birthDate } : {}),
        },
      });
    });
  },

  /** Enregistre un code OTP haché. */
  /**
   * `consumedAt` renseigné : la ligne naît consommée — F0.14 RD-4, la demande
   * sans objet fait le même travail qu'une vraie, sans laisser de code
   * utilisable.
   */
  async enregistrerCodeOtp(
    db: PrismaClient,
    email: string,
    codeHash: string,
    expiresAt: Date,
    options: { readonly consumedAt?: Date; readonly ipAddress?: string } = {},
  ) {
    return db.otpCode.create({
      data: {
        email,
        codeHash,
        expiresAt,
        ...(options.consumedAt ? { consumedAt: options.consumedAt } : {}),
        ...(options.ipAddress ? { ipAddress: options.ipAddress } : {}),
      },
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

// ═══════════════════════════════════════════════════════════════════════════
// F0.11 — le compte : désactivation, suppression, anonymisation
//
// **En SQL écrit à la main, et c'est délibéré.** L'anonymisation touche seize
// tables, dont plusieurs dont le schéma Prisma a divergé de la base à
// l'anglicisation (`address.label`, `wallet.balance`…) : un appel Prisma sur
// l'une d'elles échouerait au moment où il ne faut pas. Le SQL nomme les
// colonnes réelles ; les tests le jouent sur la base réelle, sous `jp_app`.
// ═══════════════════════════════════════════════════════════════════════════

/** Les statuts d'une commande « en cours » : ni brouillon, ni close (spec F0.11 §3). */
export const STATUTS_COMMANDE_EN_COURS = [
  'paid',
  'awaiting_threshold',
  'preparing',
  'shipped',
  'delivered',
] as const;

export interface LigneCompte {
  readonly id: string;
  readonly email: string;
  readonly status: 'active' | 'deactivated' | 'suspended' | 'deleted';
  readonly deactivated_at: Date | null;
  readonly deletion_requested_at: Date | null;
}

export const depotCompte = {
  async lire(db: Tx, userId: string): Promise<LigneCompte | null> {
    const lignes = await db.$queryRaw<LigneCompte[]>`
      SELECT id, email, status::text AS status, deactivated_at, deletion_requested_at
        FROM app_user WHERE id = ${userId}::uuid`;
    return lignes[0] ?? null;
  },

  /** Verrouille la ligne du compte le temps de la transaction. */
  async lireVerrouille(db: Prisma.TransactionClient, userId: string): Promise<LigneCompte | null> {
    const lignes = await db.$queryRaw<LigneCompte[]>`
      SELECT id, email, status::text AS status, deactivated_at, deletion_requested_at
        FROM app_user WHERE id = ${userId}::uuid FOR UPDATE`;
    return lignes[0] ?? null;
  },

  /** Les commandes en cours comme ACHETEUSE — rend leurs identifiants. */
  async commandesAchatEnCours(db: Tx, userId: string): Promise<string[]> {
    const lignes = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM sales_order
       WHERE buyer_id = ${userId}::uuid
         AND status::text = ANY(${[...STATUTS_COMMANDE_EN_COURS]}::text[])
       ORDER BY created_at`;
    return lignes.map((l) => l.id);
  },

  /** Les commandes en cours qui contiennent une ligne de SA boutique. */
  async commandesVenteEnCours(db: Tx, userId: string): Promise<number> {
    const [l] = await db.$queryRaw<{ n: bigint }[]>`
      SELECT count(DISTINCT o.id) AS n
        FROM sales_order o
        JOIN order_line ol ON ol.order_id = o.id
        JOIN shop s ON s.id = ol.shop_id
       WHERE s.user_id = ${userId}::uuid
         AND o.status::text = ANY(${[...STATUTS_COMMANDE_EN_COURS]}::text[])`;
    return Number(l?.n ?? 0);
  },

  async consequences(db: Tx, userId: string) {
    const [l] = await db.$queryRaw<
      { cagnotte: number | null; commandes: bigint; avis: bigint; boutique: boolean }[]
    >`
      SELECT
        (SELECT balance FROM wallet WHERE user_id = ${userId}::uuid) AS cagnotte,
        (SELECT count(*) FROM sales_order
          WHERE buyer_id = ${userId}::uuid AND status::text <> 'draft') AS commandes,
        (SELECT count(*) FROM review WHERE author_id = ${userId}::uuid) AS avis,
        EXISTS (SELECT 1 FROM shop WHERE user_id = ${userId}::uuid AND deleted_at IS NULL) AS boutique`;
    return {
      cagnotte: Math.max(0, l?.cagnotte ?? 0),
      commandesPassees: Number(l?.commandes ?? 0),
      avis: Number(l?.avis ?? 0),
      boutique: l?.boutique ?? false,
    };
  },

  async desactiver(db: Tx, userId: string, maintenant: Date) {
    await db.$executeRaw`
      UPDATE app_user SET status = 'deactivated', deactivated_at = ${maintenant}
       WHERE id = ${userId}::uuid AND status = 'active'`;
  },

  /** Réactiver annule aussi une suppression programmée : on revient, on reste. */
  async reactiver(db: Tx, userId: string) {
    await db.$executeRaw`
      UPDATE app_user SET status = 'active', deactivated_at = NULL, deletion_requested_at = NULL
       WHERE id = ${userId}::uuid AND status = 'deactivated'`;
  },

  /** Un compte actif passe désactivé ; un compte suspendu le reste (la sanction ne s'efface pas). */
  async programmerSuppression(db: Tx, userId: string, maintenant: Date) {
    await db.$executeRaw`
      UPDATE app_user SET
        status = CASE WHEN status = 'active' THEN 'deactivated'::user_status ELSE status END,
        deactivated_at = CASE WHEN status = 'active' THEN ${maintenant} ELSE deactivated_at END,
        deletion_requested_at = ${maintenant}
       WHERE id = ${userId}::uuid AND status IN ('active', 'deactivated', 'suspended')`;
  },

  async annulerSuppression(db: Tx, userId: string) {
    await db.$executeRaw`
      UPDATE app_user SET
        status = CASE WHEN status = 'deactivated' THEN 'active'::user_status ELSE status END,
        deactivated_at = CASE WHEN status = 'deactivated' THEN NULL ELSE deactivated_at END,
        deletion_requested_at = NULL
       WHERE id = ${userId}::uuid AND deletion_requested_at IS NOT NULL`;
  },

  /**
   * Une page de comptes échus, les plus anciens d'abord, APRÈS le curseur.
   * La pagination par curseur n'est pas un luxe : avec un simple `LIMIT`,
   * cent comptes reportés (commande en cours) en tête de liste bloqueraient
   * pour toujours tous ceux qui les suivent.
   */
  async echus(
    db: Tx,
    avant: Date,
    apres: { readonly le: Date; readonly id: string } | null,
    limite = 100,
  ): Promise<{ id: string; le: Date }[]> {
    return apres
      ? db.$queryRaw<{ id: string; le: Date }[]>`
          SELECT id, deletion_requested_at AS le FROM app_user
           WHERE deletion_requested_at IS NOT NULL AND deletion_requested_at <= ${avant}
             AND (deletion_requested_at, id) > (${apres.le}, ${apres.id}::uuid)
           ORDER BY deletion_requested_at, id LIMIT ${limite}`
      : db.$queryRaw<{ id: string; le: Date }[]>`
          SELECT id, deletion_requested_at AS le FROM app_user
           WHERE deletion_requested_at IS NOT NULL AND deletion_requested_at <= ${avant}
           ORDER BY deletion_requested_at, id LIMIT ${limite}`;
  },

  /**
   * L'anonymisation, table par table — spec F0.11 §4. L'ordre compte : les
   * lignes qui en référencent d'autres partent d'abord, la ligne `app_user`
   * en dernier (la contrainte « supprimé ⇒ anonyme » la vérifie).
   */
  async anonymiser(
    db: Prisma.TransactionClient,
    userId: string,
    emailActuel: string,
    maintenant: Date,
  ) {
    const u = userId;
    // Plus aucun appareil connecté.
    await db.$executeRaw`DELETE FROM access_token WHERE session_id IN (SELECT id FROM session WHERE user_id = ${u}::uuid)`;
    await db.$executeRaw`DELETE FROM session WHERE user_id = ${u}::uuid`;
    // F13.3 — plus aucune notification poussée vers ses téléphones.
    await db.$executeRaw`DELETE FROM push_token WHERE user_id = ${u}::uuid`;
    // Ce qui désigne la personne ou porte son adresse en clair.
    await db.$executeRaw`DELETE FROM external_identity WHERE user_id = ${u}::uuid`;
    await db.$executeRaw`DELETE FROM otp_code WHERE email = ${emailActuel}`;
    await db.$executeRaw`DELETE FROM email_change_request WHERE user_id = ${u}::uuid`;
    // F0.15 (revue C3) — les avertissements de sécurité portent des adresses
    // et, jusqu'à l'envoi, un lien de contestation.
    await db.$executeRaw`DELETE FROM notification WHERE recipient_id = ${u}::uuid AND type LIKE 'securite.%'`;
    // Préférences et intentions, sans valeur de preuve.
    await db.$executeRaw`DELETE FROM buyer_profile WHERE user_id = ${u}::uuid`;
    await db.$executeRaw`DELETE FROM notification_preference WHERE user_id = ${u}::uuid`;
    await db.$executeRaw`DELETE FROM stock_alert WHERE user_id = ${u}::uuid`;
    await db.$executeRaw`DELETE FROM event_reminder WHERE user_id = ${u}::uuid`;
    await db.$executeRaw`DELETE FROM cart_line WHERE cart_id IN (SELECT id FROM cart WHERE user_id = ${u}::uuid)`;
    await db.$executeRaw`DELETE FROM cart WHERE user_id = ${u}::uuid`;
    // Les listes d'abonnés restent justes (US-SOCIAL-04) : compteurs d'abord.
    // Le TYPE d'abonnement dit quel compteur baisse : suivre une personne
    // comme créatrice ne compte pas pour sa boutique, et inversement.
    await db.$executeRaw`
      UPDATE shop SET followers_count = GREATEST(0, followers_count - 1)
       WHERE deleted_at IS NULL AND user_id IN (
         SELECT followed_id FROM follow WHERE follower_id = ${u}::uuid AND type = 'shop')`;
    await db.$executeRaw`
      UPDATE creator_profile SET followers_count = GREATEST(0, followers_count - 1)
       WHERE user_id IN (
         SELECT followed_id FROM follow WHERE follower_id = ${u}::uuid AND type = 'creator')`;
    await db.$executeRaw`DELETE FROM follow WHERE follower_id = ${u}::uuid OR followed_id = ${u}::uuid`;
    // La liste de clientes d'une boutique ne garde pas une personne partie (US-FID-03).
    await db.$executeRaw`DELETE FROM customer_rank WHERE user_id = ${u}::uuid`;
    await db.$executeRaw`DELETE FROM customer_note WHERE user_id = ${u}::uuid`;
    await db.$executeRaw`DELETE FROM club_membership WHERE user_id = ${u}::uuid`;
    // Référencées par les commandes (RESTRICT) : la ligne reste, l'adresse part.
    await db.$executeRaw`
      UPDATE address SET label = '', neighborhood = '', landmarks = NULL, recipient_phone = NULL,
             deleted_at = COALESCE(deleted_at, ${maintenant})
       WHERE user_id = ${u}::uuid`;
    // F0.3 — les demandes de récupération portent des adresses, un prénom, un
    // téléphone déclarés : elles partent avec le compte. Avant la boutique :
    // une demande ouverte gèlerait son numéro (déclencheur `shop_msisdn_gele`).
    await db.$executeRaw`DELETE FROM password_recovery_request WHERE target_user_id = ${u}::uuid`;
    // La boutique disparaît ; ses commandes, factures et avis restent.
    await db.$executeRaw`
      UPDATE shop SET deleted_at = COALESCE(deleted_at, ${maintenant}), mobile_money_msisdn = NULL
       WHERE user_id = ${u}::uuid`;
    // Les valeurs DÉCLARÉES de la vérification ; le verdict reste (F0.6).
    await db.$executeRaw`
      UPDATE verification_request SET declared_msisdn = NULL, declared_holder_name = NULL
       WHERE requester_id = ${u}::uuid
         AND (declared_msisdn IS NOT NULL OR declared_holder_name IS NOT NULL)`;
    // Retirés de la vue, conservés pour un éventuel signalement (R-X9).
    await db.$executeRaw`
      UPDATE content SET deleted_at = ${maintenant} WHERE author_id = ${u}::uuid AND deleted_at IS NULL`;
    // Enfin l'identité elle-même.
    await db.$executeRaw`
      UPDATE app_user SET
        status = 'deleted', email = 'supprime+' || id || '@jp.invalid',
        first_name = NULL, last_name = NULL, phone = NULL, phone_verified_at = NULL,
        photo_url = NULL, birth_date = NULL, gender = NULL, password_fingerprint = NULL,
        deactivated_at = NULL, deletion_requested_at = NULL, deleted_at = ${maintenant}
       WHERE id = ${u}::uuid`;
  },
} as const;
