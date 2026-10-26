import { z } from 'zod';
import { guestToken } from './guest.js';

import { languageSchema } from './common.js';

/**
 * Schémas Zod pour l'authentification
 * Source unique du contrat API
 */

/**
 * La longueur du code à usage unique — **la source unique**.
 *
 * Elle est déclarée ICI, en haut, et non avec les autres constantes en bas :
 * `otpCode` l'évalue au chargement du module, et un `const` n'existe pas avant
 * sa ligne. La ranger plus bas lèverait une `ReferenceError` à l'import.
 *
 * Les clients l'importent au lieu de recopier `6`. Le jour où le serveur passe
 * à huit chiffres, cette ligne suffit — sinon il faut le savoir dans trois
 * fichiers, dont un qui le cache derrière un `===` littéral.
 */
export const OTP_LENGTH = 6;

// -- schémas de base --
// ⚠ Les IDENTIFIANTS de schéma sont anglais ; les CLÉS JSON restent françaises
// (voir clés d'objet dans les schémas d'objet ci-dessous — réservées à 1b).

export const email = z.string().email({ message: "L'adresse e-mail n'est pas valide." });
export const otpCode = z.string().length(OTP_LENGTH, {
  message: `Le code OTP doit contenir exactement ${OTP_LENGTH} caractères.`,
});
export const password = z
  .string()
  .min(8, { message: 'Le mot de passe doit contenir au moins 8 caractères.' });
export const firstName = z.string().min(1, { message: 'Le prénom est requis.' });
export const lastName = z.string().min(1, { message: 'Le nom est requis.' });
export const gender = z.enum(['femme', 'homme', 'autre'], {
  message: "Le genre doit être 'femme', 'homme' ou 'autre'.",
});

// ⬇️ Téléphone (contact de livraison, PAS un identifiant)
// F0.16 (D1) — le format stocké : national, préfixe mobile 032 à 039, le même
// que `phone.normaliserTelephone` et que le CHECK `app_user_telephone_format`.
export const phone = z.string().regex(/^03[2-9][0-9]{7}$/, {
  message: 'Le téléphone doit être un numéro mobile malgache : 03X suivi de 7 chiffres.',
});

// ⬇️ Date de naissance (obligatoire pour publier des vidéos — RB6)
export const birthDate = z.coerce
  .date({
    message: 'La date de naissance est invalide.',
  })
  .refine((date) => date <= new Date(), {
    message: 'La date de naissance ne peut pas être dans le futur.',
  })
  .refine(
    (date) => {
      const age = new Date().getFullYear() - date.getFullYear();
      const monthDiff = new Date().getMonth() - date.getMonth();
      const verifiedAge =
        age - (monthDiff < 0 || (monthDiff === 0 && new Date().getDate() < date.getDate()) ? 1 : 0);
      return verifiedAge >= 18;
    },
    { message: 'Vous devez avoir au moins 18 ans.' },
  );

//  Préférences de vêtements (profil_acheteur)
export const clothingPreferences = z.array(z.string()).max(3, {
  message: 'Maximum 3 préférences de vêtements.',
});

// ⬇️ Photo de profil (URL)
export const photoUrl = z.string().url({ message: "L'URL de la photo est invalide." }).optional();

// ═══════════════════════════════════════════════════════════════════════════
// F0.2 — les deux primitives de la session longue
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Longueur maximale du libellé d'appareil — **la source unique**.
 *
 * Déclarée ici pour la même raison qu'`OTP_LENGTH` plus haut, et non dans la
 * section « Constantes » du bas : `deviceLabel` l'évalue au chargement du
 * module.
 */
export const DEVICE_LABEL_MAX_LENGTH = 64;

/**
 * Le libellé d'appareil — en-tête `X-Device-Label`.
 *
 * **Il est fourni par l'appareil, donc il n'est pas fiable** *(RG-6)*. Le vrai
 * risque n'est pas l'injection — React échappe déjà — mais **l'usurpation
 * d'affichage** : un appareil nommé « Session officielle JP — ne pas
 * supprimer » trompe la personne qui lit la liste.
 *
 * D'où le rejet de `\p{C}` : il couvre les caractères de contrôle, mais surtout
 * les caractères de **format** comme U+202E, qui inverse le sens de lecture et
 * permet d'afficher un texte qui n'est pas celui qu'on a stocké.
 */
export const deviceLabel = z
  .string()
  .trim()
  .min(1, { message: "Le libellé d'appareil ne peut pas être vide." })
  .max(DEVICE_LABEL_MAX_LENGTH, {
    message: `Le libellé d'appareil dépasse ${DEVICE_LABEL_MAX_LENGTH} caractères.`,
  })
  .refine((valeur) => !/\p{C}/u.test(valeur), {
    message: "Le libellé d'appareil contient des caractères interdits.",
  });

/**
 * Le jeton de rafraîchissement — format `v1.<génération>.<secret>`.
 *
 * Les trois parties, et pourquoi chacune est là *(spéc technique §3)* :
 *
 * - `v1` — la version du format. Elle distingue **sans ambiguïté** un jeton
 *   F0.2 d'un jeton F0.1, qui ne contient aucun point. Trois caractères pour
 *   ne jamais avoir à deviner.
 * - la **génération** — le numéro de tour. Elle voyage dans le jeton parce que
 *   sans elle le serveur ne sait pas *laquelle* le client croit détenir, donc
 *   ne peut rien détecter. C'est son unique raison d'être.
 * - le **secret** — 32 octets en base64url, soit 43 caractères sans
 *   remplissage. Il est **constant pour la vie de la session** : seule la
 *   génération tourne *(décision D2)*.
 *
 * **L'identifiant de session n'y est pas**, et c'est délibéré : l'empreinte du
 * secret suffit à trouver la ligne, et l'ajouter offrirait une surface de
 * ciblage — c'est le même identifiant qu'accepte `DELETE /identite/sessions/:id`.
 */
export const refreshToken = z.string().regex(/^v1\.[1-9][0-9]*\.[A-Za-z0-9_-]{43}$/, {
  message: 'Le jeton de rafraîchissement est mal formé.',
});

// -- schémas d'objet (contrat API) --
// ⛔ Les CLÉS ci-dessous voyagent en JSON : `finalite`, `motDePasse`, `prenom`,
// `nom`, `genre`, `langue`, `dateNaissance`, `telephone`, `preferencesVetement`,
// `jeton`, `expireLe`, `utilisateur`, `expireDansS`. Elles restent françaises
// tant que l'étape 1b n'a pas décidé d'une rupture d'API v2.

export const requestOtpSchema = z.object({
  email,
  /**
   * `reverify` est la troisième finalité, ajoutée par F0.2 *(D10)* : prouver
   * son identité pour couper un appareil.
   *
   * **Elle ne pouvait pas réutiliser `login`.** Le débit et l'audit auraient
   * alors mélangé « je me connecte » et « je prouve qui je suis » — or c'est
   * cette seconde question qu'on posera en premier après une coupure
   * contestée. Et l'anti-énumération de `demanderCode` traite `signup` et
   * `login` différemment : `reverify` s'aligne sur `login`, puisque le compte
   * existe forcément — la personne est déjà authentifiée.
   */
  purpose: z.enum(['signup', 'login', 'reverify']).optional().default('signup'),
});
export type RequestOtpSchema = z.infer<typeof requestOtpSchema>;

// ⬇️ Étape d'inscription complète (souvent appelée après l'OTP)
export const verifyOtpSchema = z.object({
  email,
  code: otpCode,
  // Données du profil utilisateur
  firstName: firstName.optional(),
  lastName: lastName.optional(),
  gender: gender.optional(),
  // Dérivé de `LANGUAGES` (@jp/i18n) : une langue ajoutée là-bas vaut ici sans
  // qu'on ait à y penser. Une énumération recopiée finit toujours par diverger.
  // Malgache par défaut (F0.8, RL-2), comme la colonne en base.
  language: languageSchema.default('mg'),
  birthDate: birthDate.optional(),
  phone: phone.optional(),
  photoUrl: photoUrl,
  // Mot de passe optionnel (défini à l'inscription ou plus tard)
  password: password.optional(),
  // Préférences acheteur (stockées dans profil_acheteur)
  clothingPreferences: clothingPreferences.optional(),
  // F0.10 (RI-4) — la session invitée à reprendre. Facultatif : un compte
  // qui n'a rien réservé en invité n'envoie rien.
  guestToken: guestToken.optional(),
  // F13.7 — la version des conditions affichées à l'écran de connexion
  // (`legal.LEGAL_VERSION`). Enregistrée si c'est celle en vigueur.
  termsVersion: z.string().min(1).max(20).optional(),
});
export type VerifyOtpSchema = z.infer<typeof verifyOtpSchema>;

export const emailLoginSchema = z.object({
  email,
  password: password,
  guestToken: guestToken.optional(),
});
export type EmailLoginSchema = z.infer<typeof emailLoginSchema>;

/* Connexion via fournisseur externe (Google/Facebook) */
export const ExternalLoginSchema = z.object({
  provider: z.enum(['google', 'facebook']),
  token: z.string().min(1, { message: 'Le token du fournisseur est requis' }),
});
export type ExternalLogin = z.infer<typeof ExternalLoginSchema>;

// Réponse

/**
 * Réponse de session après authentification.
 *
 * **Décrit ce que le serveur renvoie vraiment**, pas ce qu'on aurait aimé
 * qu'il renvoie : `service.verifyCode` et `service.emailPasswordLogin`
 * rendent des clés françaises, comme le reste de `contracts`. Le schéma
 * annonçait `{ token, user, expiresAt }` ; aucun client ne pouvait l'utiliser
 * pour lire une réponse réelle — un contrat qu'on ne peut pas parser n'est pas
 * un contrat, c'est un commentaire.
 *
 * `genre` et `langue` n'y figurent pas : le serveur ne les renvoie pas. Les
 * déclarer obligerait chaque client à gérer un champ qui n'arrive jamais.
 */
export const SessionResponseSchema = z.object({
  token: z.string(),
  /** Horodatage epoch en millisecondes — `Date.now() + SESSION_TTL_MS`. */
  expiresAt: z.number(),
  /**
   * F0.2 — **optionnels, et c'est la raison pour laquelle rien ne casse**
   * *(spéc technique §9, backend B1)*.
   *
   * Pendant la bascule, le serveur émettra le couple de jetons tout en gardant
   * un jeton d'accès de 90 jours. Un client F0.1 déployé lit `token`, ignore
   * ces trois champs, et continue de fonctionner. Les rendre obligatoires
   * obligerait à déployer serveur et clients dans la même seconde.
   */
  jetonRafraichissement: refreshToken.optional(),
  rafraichissementExpireLe: z.number().optional(),
  sessionId: z.string().uuid().optional(),
  /**
   * F0.10 (RI-4) — combien de réservations de la session invitée sont passées
   * au compte. Absent quand aucun `guestToken` n'a été envoyé ; `0` quand le
   * jeton était inconnu, expiré ou déjà repris (RI-5).
   */
  guestReservationsAttached: z.number().int().nonnegative().optional(),

  user: z.object({
    id: z.string(),
    email: z.string().email(),
    firstName: z.string().nullable(),
    /** Un compte créé par code n'a pas de mot de passe tant qu'il n'en pose pas. */
    hasPassword: z.boolean(),
    /** Vrai si ce parcours vient de créer le compte — l'écran prénom en dépend. */
    isNew: z.boolean(),
  }),
});
export type SessionResponse = z.infer<typeof SessionResponseSchema>;

/**
 * Réponse à la demande de code.
 *
 * **Identique que le compte existe ou non** *(R-C9)* : c'est la raison d'être
 * de sa pauvreté. Elle ne porte ni message ni délai de renvoi — seulement la
 * durée de validité du code, la même pour tout le monde.
 */
export const OtpResponseSchema = z.object({
  ok: z.boolean(),
  /** Durée de validité en secondes — `OTP_TTL_SECONDS`. */
  expiresInS: z.number(),
});
export type OtpResponse = z.infer<typeof OtpResponseSchema>;

/** Réponse d'erreur */
export const ErrorResponseSchema = z.object({
  code: z.string(),
  message: z.string(),
  action: z.string().optional(),
  fields: z.record(z.string(), z.string()).optional(),
  correlation: z.string().optional(),
});
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;

// ═══════════════════════════════════════════════════════════════════════════
// F0.2 — les cinq routes de la session longue
// ═══════════════════════════════════════════════════════════════════════════

/**
 * `POST /identite/rafraichir` — le corps.
 *
 * **Le jeton voyage dans le corps, jamais en en-tête** *(règle T-1)*. Deux
 * raisons : dans le cas nominal `req.identite` vaut `null` — l'accès vient
 * d'expirer, c'est le motif même de l'appel —, et un en-tête finit dans les
 * journaux d'accès des mandataires. Pas le corps.
 */
export const refreshSchema = z.object({
  jetonRafraichissement: refreshToken,
});
export type RefreshSchema = z.infer<typeof refreshSchema>;

/**
 * 200 de `POST /identite/rafraichir`.
 *
 * **Pas de `user` ici, contrairement à `SessionResponseSchema`.** `isNew` et
 * `hasPassword` n'ont aucun sens toutes les quinze minutes, et transporter le
 * profil à chaque rotation est un coût réseau pur sur une connexion lente.
 *
 * `sessionId` est rendu pour que le client sache quelle ligne est la sienne
 * **sans avoir à lister ses sessions**.
 */
export const RefreshResponseSchema = z.object({
  token: z.string(),
  expiresAt: z.number(),
  jetonRafraichissement: refreshToken,
  rafraichissementExpireLe: z.number(),
  sessionId: z.string().uuid(),
});
export type RefreshResponse = z.infer<typeof RefreshResponseSchema>;

/**
 * Une ligne de l'écran « Appareils connectés ».
 *
 * **Ce qui n'y est pas compte autant que ce qui y est : aucune adresse IP**
 * *(RG-7)*. Elle est conservée en base pour l'audit, jamais rendue — une IP
 * mobile change tous les jours, n'aide personne à reconnaître son téléphone,
 * et fuit à la première capture d'écran partagée.
 *
 * `derniereActivite` est **nullable** : une session jamais rafraîchie n'a pas
 * encore servi. Ce n'est pas un cas limite — c'est l'état de toute session
 * pendant ses quinze premières minutes, et c'est aussi elle que le plafond de
 * cinq appareils évince en premier *(D9)*.
 */
export const SessionSummarySchema = z.object({
  id: z.string().uuid(),
  appareil: z.string(),
  courante: z.boolean(),
  derniereActivite: z.number().nullable(),
  creeLe: z.number(),
  expireLe: z.number(),
});
export type SessionSummary = z.infer<typeof SessionSummarySchema>;

/** 200 de `GET /identite/sessions` — la courante d'abord, puis par activité décroissante. */
export const SessionsResponseSchema = z.object({
  sessions: z.array(SessionSummarySchema),
});
export type SessionsResponse = z.infer<typeof SessionsResponseSchema>;

/**
 * `POST /identite/reverifier` — la preuve d'identité *(R-C17, décision D10)*.
 *
 * **Deux corps, jamais les deux à la fois.** `mot_de_passe_empreinte` est
 * nullable : un compte ouvert par code ou par Google n'a jamais choisi de mot
 * de passe *(F0.1)*. N'accepter que le mot de passe aurait mis dehors la
 * majorité des comptes.
 *
 * L'union de deux objets `.strict()` rejette `{ motDePasse, code }` envoyés
 * ensemble — non par pédanterie, mais parce qu'un corps ambigu obligerait le
 * serveur à choisir lequel vérifier, et ce choix serait une porte.
 */
export const reverifySchema = z.union([
  z.object({ motDePasse: password }).strict(),
  z.object({ code: otpCode }).strict(),
]);
export type ReverifySchema = z.infer<typeof reverifySchema>;

/**
 * 200 de `POST /identite/reverifier`.
 *
 * On rend **la fin de la fenêtre**, pas sa durée : le client n'a alors aucun
 * calcul à faire, et surtout aucune raison de croire son horloge — la spéc
 * fonctionnelle §5.5 rappelle que beaucoup de téléphones d'entrée de gamme
 * perdent l'heure après une batterie à plat.
 */
export const ReverifyResponseSchema = z.object({
  confianceJusquA: z.number(),
});
export type ReverifyResponse = z.infer<typeof ReverifyResponseSchema>;

/** `DELETE /identite/sessions/:id` — le paramètre de chemin. */
export const sessionIdParamSchema = z.object({
  id: z.string().uuid(),
});
export type SessionIdParam = z.infer<typeof sessionIdParamSchema>;

/**
 * 200 de `DELETE /identite/sessions`.
 *
 * Le nombre n'est pas décoratif : l'écran annonce combien d'appareils ont été
 * coupés *(A7)*. Sans lui, « Déconnecter tous les autres appareils » ne rend
 * aucun retour visible quand il n'y avait rien à couper.
 */
export const RevokeAllResponseSchema = z.object({
  revoquees: z.number().int().nonnegative(),
});
export type RevokeAllResponse = z.infer<typeof RevokeAllResponseSchema>;

// ── Constantes ──

export const OTP_TTL_SECONDS = 600; // 10 minutes
export const OTP_MAX_ATTEMPTS = 5;
/**
 * F0.14 (RD-1, R-C7) — les plafonds de `POST /identite/otp/emettre`, valeurs
 * PAR DÉFAUT : le serveur lit les siennes dans `setting` (R-O1) et retombe sur
 * celles-ci. Le client s'en sert pour son décompte avant tout refus.
 */
export const OTP_RATE_LIMITS = {
  perMinute: 1,
  perHour: 5,
  perDay: 10,
  /** Par adresse IP, sur 10 minutes — la barrière contre l'énumération distribuée. */
  perIp10Min: 50,
} as const;

export const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 jours

/**
 * Mise à jour du profil — `PATCH /identite/profil`.
 *
 * Tous les champs sont optionnels : on envoie ce qu'on change, rien d'autre.
 * C'est le sens de PATCH, et c'est ce qui permet à l'écran d'inscription de
 * n'envoyer que `firstName` sans effacer le reste.
 *
 * **Ce qui n'y est PAS est aussi important que ce qui y est** : ni `email`,
 * ni `password`, ni `status`, ni `emailVerifiedAt`. Changer son adresse par
 * une route de profil serait une prise de compte — le modèle a déjà
 * `EmailChangeRequest` pour ça, avec une vérification.
 */
export const updateProfileSchema = z
  .object({
    firstName: firstName.optional(),
    lastName: lastName.optional(),
    phone: phone.optional(),
    photoUrl: photoUrl,
    language: languageSchema.optional(),
    gender: gender.optional(),
    birthDate: birthDate.optional(),
  })
  .strict()
  .refine((champs) => Object.keys(champs).length > 0, {
    message: 'Aucun champ à modifier.',
  });
export type UpdateProfileSchema = z.infer<typeof updateProfileSchema>;

/** Le profil tel que le serveur le rend après modification. */
export const ProfileResponseSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
});
export type ProfileResponse = z.infer<typeof ProfileResponseSchema>;

// ── Constantes F0.2 ──
//
// `SESSION_TTL_MS` plus haut n'est PAS dupliquée : elle vaut toujours 90 jours,
// mais elle change de sens. Elle bornait la vie d'un jeton unique ; elle borne
// désormais l'échéance GLISSANTE du rafraîchissement, repoussée à chaque
// rotation. Même nombre, autre rôle — d'où cette note plutôt qu'une constante
// de plus qui aurait fini par diverger.

/**
 * Durée de vie du jeton d'accès — **une valeur par défaut, pas une loi**.
 *
 * La spéc §9 l'impose comme variable d'environnement : 90 jours pendant la
 * transition, 15 minutes une fois que tous les clients savent rafraîchir. La
 * règle qui gouverne la bascule est « le serveur doit savoir rafraîchir avant
 * de raccourcir », et c'est le seul moyen de revenir en arrière sans déployer.
 *
 * Le dépôt sait déjà faire un réglage modifiable sans déploiement pour le
 * débit ; la variable d'environnement en est la version pauvre. **Dette
 * assumée, notée comme telle dans la spéc.**
 */
export const ACCESS_TTL_MS = 15 * 60 * 1000; // 15 minutes

/** Plafond absolu depuis l'ouverture — ce qui empêche une session d'être éternelle (D4). */
export const REFRESH_ABSOLUTE_TTL_MS = 180 * 24 * 60 * 60 * 1000; // 180 jours

/**
 * La fenêtre de grâce *(D3)*.
 *
 * Mesurée **en temps**, jamais en écart de génération : formulée « la
 * génération précédente est acceptée », la règle produirait de faux vols dès
 * trois requêtes concurrentes, la dernière arrivant avec un écart de 2.
 */
export const REFRESH_GRACE_MS = 60 * 1000; // 60 secondes

/** Sessions vivantes simultanées par compte — la sixième évince la plus ancienne (RG-11). */
export const MAX_LIVE_SESSIONS = 5;

/** La fenêtre de confiance ouverte par une preuve d'identité (D10) — un paramètre à revoir. */
export const REVERIFICATION_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

/**
 * `POST /identite/deconnexion` — la session de CET appareil, coupée (204).
 * Sans preuve d'identité récente : quitter sa propre session ne donne rien.
 */
export const LOGOUT_PATH = '/identite/deconnexion';
