/**
 * Identite — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 */
import { createHash, randomInt } from 'node:crypto';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { depot } from './repository.js';
import { ERREURS } from './erreurs.js';
import { ouvrirSession, type Identite } from '../../plateforme/auth.js'; // Déjà implémenté en S3
import { journaliser } from '../../plateforme/audit.js';
import { contexte } from '../../plateforme/contexte.js';
import { EVENEMENTS, mesurer } from '../../observabilite/index.js';
import { EMIS } from './events.js';
import { auth } from '@jp/contracts';

// Hash du mot de passe (SHA-256 pour la structure actuelle, Argon2id plus tard)
function hashMotDePasse(password: string): string {
  return createHash('sha256').update(password).digest('hex');
}

// Hash du code OTP
function hashOtp(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

/**
 * Marque un chemin que l'étape `backend` doit écrire.
 *
 * Jumelle de celle de `plateforme/auth.ts`. Les deux disparaissent ensemble
 * à l'étape `backend` — on ne factorise pas un échafaudage.
 */
function nonImplemente(quoi: string): never {
  throw new Error(`F0.2 — ${quoi} n'est pas encore implémenté (étape backend).`);
}

export const service = {
  /** Étape 1 : Demande d'envoi d'un code OTP. (R-C9 : réponse identique) */
  async demanderCode(db: PrismaClient, params: { email: string; purpose?: 'signup' | 'login' }) {
    const email = params.email.toLowerCase();
    const utilisateurExistant = await depot.trouverParEmail(db, email);

    const purpose = params.purpose ?? 'signup';

    if (
      (purpose === 'signup' && utilisateurExistant) ||
      (purpose === 'login' && !utilisateurExistant)
    ) {
      return { ok: true, expiresInS: auth.OTP_TTL_SECONDS };
    }

    const code = randomInt(100000, 999999).toString();
    await depot.enregistrerCodeOtp(
      db,
      email,
      hashOtp(code),
      new Date(Date.now() + auth.OTP_TTL_SECONDS * 1000),
    );

    mesurer(EVENEMENTS.codeOtpEnvoye, { purpose });
    // ⚠️ DÉVELOPPEMENT UNIQUEMENT — rien n'envoie encore le code (F0.1).
    //
    // Opt-in EXPLICITE : sans OTP_EN_CLAIR=1, rien ne s'affiche. Une garde du
    // genre `NODE_ENV !== 'production'` s'ouvrirait toute seule le jour où la
    // variable n'est pas posée sur le serveur — et c'est fréquent.
    //
    // `console.warn` et NON `journal()` : le nettoyeur d'observabilité retire
    // les clés `code` et `codeOtp`. C'est volontaire, on ne le contourne pas.
    if (process.env['OTP_EN_CLAIR'] === '1') {
      console.warn(`⚠️  [DEV] code OTP pour ${email} : ${code}`);
    }

    return { ok: true, expiresInS: auth.OTP_TTL_SECONDS };
  },

  /** Étape 2 : Vérification de l'OTP, création de compte complet et ouverture de session. */
  async verifierCode(
    db: PrismaClient,
    params: auth.VerifyOtpSchema, // Type complet du contrat
  ) {
    const email = params.email.toLowerCase();
    const otp = await depot.trouverDernierOtp(db, email);

    if (!otp) throw ERREURS.OTP_EXPIRE();
    if (otp.attempts >= auth.OTP_MAX_ATTEMPTS) throw ERREURS.OTP_TENTATIVES_DEPASSEES();

    if (otp.codeHash !== hashOtp(params.code)) {
      await depot.incrementerTentativeOtp(db, otp.id);
      throw ERREURS.OTP_INVALIDE(auth.OTP_MAX_ATTEMPTS - otp.attempts - 1);
    }

    await depot.consommerOtp(db, otp.id);

    let utilisateur = await depot.trouverParEmail(db, email);
    const estNouveau = !utilisateur;

    // ⬇️ Si nouveau compte, on crée TOUT : utilisateur + profil acheteur
    if (!utilisateur) {
      utilisateur = await depot.creerUtilisateur(db, {
        ...params, // On passe toutes les infos
        passwordFingerprint: params.password ? hashMotDePasse(params.password) : null,
      });
      mesurer(EVENEMENTS.compteCree);
    } else {
      // Cas : utilisateur existant, mais il définit son mot de passe ou ses préférences
      if (params.password && !utilisateur.passwordFingerprint) {
        await depot.definirMotDePasse(db, utilisateur.id, hashMotDePasse(params.password));
      }
      if (params.clothingPreferences && params.clothingPreferences.length > 0) {
        await depot.mettreAJourProfilAcheteur(db, utilisateur.id, params.clothingPreferences);
      }
    }

    const ctx = contexte();
    const session = await ouvrirSession(db, {
      userId: utilisateur.id,
      ...(ctx?.ipAddress ? { ipAddress: ctx.ipAddress } : {}),
    });

    await journaliser(db, {
      action: estNouveau ? EMIS[0] : EMIS[1],
      cibleType: 'utilisateur',
      targetId: utilisateur.id,
    });

    return {
      token: session.jeton,
      expiresAt: Date.now() + auth.SESSION_TTL_MS,
      user: {
        id: utilisateur.id,
        email: utilisateur.email,
        firstName: utilisateur.firstName,
        hasPassword: Boolean(utilisateur.passwordFingerprint),
        isNew: estNouveau,
      },
    };
  },

  /**
   * Met à jour le profil de l'utilisateur CONNECTÉ.
   *
   * `userId` vient de la session, jamais du corps de la requête. C'est toute
   * la différence entre « je modifie mon profil » et « je modifie celui de
   * n'importe qui » : un `userId` accepté depuis le corps ferait de cette
   * route une prise de compte en une ligne.
   */
  async mettreAJourProfil(db: PrismaClient, userId: string, champs: auth.UpdateProfileSchema) {
    const utilisateur = await depot.mettreAJourProfil(db, userId, champs);

    await journaliser(db, {
      action: 'profil.modifie',
      cibleType: 'utilisateur',
      targetId: utilisateur.id,
      // Les NOMS des champs, pas leurs valeurs. Un journal d'audit répond à
      // « qui a changé quoi, et quand ». Recopier le téléphone ici en ferait
      // une seconde copie à protéger, sans rien apprendre de plus.
      apres: { champs: Object.keys(champs) },
    });

    return {
      id: utilisateur.id,
      email: utilisateur.email,
      firstName: utilisateur.firstName,
      lastName: utilisateur.lastName,
    };
  },

  /** Connexion classique par Email + Mot de passe. */
  async connexionEmailMotDePasse(db: PrismaClient, params: { email: string; password: string }) {
    const email = params.email.toLowerCase();
    const utilisateur = await depot.trouverParEmail(db, email);

    if (!utilisateur || !utilisateur.passwordFingerprint) {
      throw ERREURS.IDENTIFIANTS_INCORRECTS();
    }

    const hash = hashMotDePasse(params.password);
    if (hash !== utilisateur.passwordFingerprint) {
      throw ERREURS.IDENTIFIANTS_INCORRECTS();
    }

    const ctx = contexte();
    const session = await ouvrirSession(db, {
      userId: utilisateur.id,
      ...(ctx?.ipAddress ? { ipAddress: ctx.ipAddress } : {}),
    });

    await journaliser(db, {
      action: EMIS[1],
      cibleType: 'utilisateur',
      targetId: utilisateur.id,
    });

    return {
      token: session.jeton,
      expiresAt: Date.now() + auth.SESSION_TTL_MS,
      user: {
        id: utilisateur.id,
        email: utilisateur.email,
        firstName: utilisateur.firstName,
        hasPassword: true,
        isNew: false,
      },
    };
  },
  // ═════════════════════════════════════════════════════════════════════════
  // F0.2 — session longue et multi-appareil · SQUELETTE
  //
  // ⚠ Rien n'est implémentable ici avant la migration M1 : `Session` n'a ni
  //   `generation`, ni `graceUntil`, ni `absoluteExpiresAt`, ni
  //   `refreshSecretHash`, et `AccessToken` n'existe pas. Une requête écrite
  //   maintenant ne compilerait pas — c'est la raison d'être de l'ordre
  //   `squelette` → `bdd` → `backend`.
  // ═════════════════════════════════════════════════════════════════════════

  /**
   * `POST /identite/rafraichir` — la rotation *(§8.1)*.
   *
   * Le service ne fait ici qu'un travail d'aiguillage : `rafraichirSession`
   * porte la mécanique, et lui traduit les trois issues d'échec en erreurs du
   * domaine — `inconnu` et `expiree` vers `NON_AUTHENTIFIE`, `reutilisation`
   * vers `REJEU_DETECTE`.
   *
   * **Les échecs sont indifférenciés à dessein**, sauf le rejeu : lui seul
   * change le message affiché. Les autres mènent au même écran, et les
   * distinguer renseignerait un attaquant.
   *
   * Émet `session.rafraichie` — et `session.reutilisation_detectee` avec son
   * entrée d'audit quand le rejeu est avéré. **Jamais le secret ni son
   * empreinte dans l'un ou l'autre** *(I-2)*.
   */
  rafraichir(
    _db: PrismaClient,
    _params: { readonly jetonRafraichissement: string; readonly appareil?: string },
  ): Promise<auth.RefreshResponse> {
    return nonImplemente('service.rafraichir');
  },

  /**
   * `GET /identite/sessions` — la liste des appareils *(§8.2)*.
   *
   * La courante d'abord, puis par dernière activité décroissante.
   * **Aucune adresse IP** *(RG-7)*, et l'appartenance se lit dans l'identité,
   * jamais dans la requête *(RG-10)*.
   */
  listerSessions(_db: PrismaClient, _identite: Identite): Promise<auth.SessionsResponse> {
    return nonImplemente('service.listerSessions');
  },

  /**
   * `POST /identite/reverifier` — la preuve d'identité *(§8.3, D10)*.
   *
   * Deux chemins : le mot de passe s'il en existe un, sinon un code reçu par
   * courriel. `passwordFingerprint` est **nullable** — un compte ouvert par
   * code ou par Google n'en a jamais choisi, et c'est le cas courant, pas
   * l'exception.
   *
   * Échec → `IDENTIFIANTS_INCORRECTS`, **indifférencié** entre un mauvais mot
   * de passe et un mauvais code.
   */
  reverifier(
    _db: PrismaClient,
    _identite: Identite,
    _preuve: auth.ReverifySchema,
  ): Promise<auth.ReverifyResponse> {
    return nonImplemente('service.reverifier');
  },

  /**
   * `DELETE /identite/sessions/:id` — couper un appareil *(§8.4)*.
   *
   * **404 et non 403** si la session appartient à quelqu'un d'autre : un 403
   * confirmerait que l'identifiant existe.
   *
   * Naturellement idempotente — couper un appareil déjà coupé rend le même
   * résultat. D'où l'absence de clé d'idempotence : celle-ci est réservée aux
   * opérations à effet non rejouable, un courriel envoyé, un paiement.
   *
   * **Couper sa propre session EST la déconnexion.** Pas de route dédiée.
   */
  couperAppareil(_db: PrismaClient, _identite: Identite, _sessionId: string): Promise<void> {
    return nonImplemente('service.couperAppareil');
  },

  /**
   * `DELETE /identite/sessions` — tout déconnecter sauf ici *(§8.5, RG-8)*.
   *
   * Une seule écriture ; les jetons d'accès tombent par la jointure,
   * immédiatement et **sans écriture sur `access_token`** *(I-9)*.
   *
   * Rend le nombre coupé parce que l'écran l'annonce — sans lui, le bouton ne
   * donne aucun retour visible quand il n'y avait rien à couper.
   */
  couperLesAutresAppareils(
    _db: PrismaClient,
    _identite: Identite,
  ): Promise<auth.RevokeAllResponse> {
    return nonImplemente('service.couperLesAutresAppareils');
  },
} as const;
