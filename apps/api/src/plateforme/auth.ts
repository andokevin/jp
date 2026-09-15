/**
 * Sessions et garde de route — S3.3 · R-C
 *
 * Le jeton n'est **jamais** stocké en clair : seule son empreinte SHA-256
 * l'est. Une fuite de la base ne donne donc aucune session utilisable — c'est
 * le même raisonnement que pour un mot de passe, appliqué à un jeton.
 *
 * `S3` fournit le mécanisme : vérifier, poser le contexte, garder une route.
 * `F0.1` fournira l'émission — le code à usage unique, l'inscription. Les
 * deux se rencontrent sur la table `session`.
 */
import { createHash, randomBytes } from 'node:crypto';
import type { PrismaClient } from '../genere/prisma/client.js';
import { erreurs } from './erreurs.js';
import { auth } from '@jp/contracts';

/** Durée d'une session. Longue à dessein : on ne redemande pas un code tous les jours. */
export const DUREE_SESSION_MS = 90 * 24 * 60 * 60 * 1000;

export interface Identite {
  readonly userId: string;
  readonly sessionId: string;
}

export function empreinteJeton(jeton: string): string {
  return createHash('sha256').update(jeton).digest('hex');
}

/** Un jeton opaque de 32 octets. Assez long pour être hors de portée d'une recherche exhaustive. */
export function nouveauJeton(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * Ouvre une session et rend le jeton EN CLAIR — la seule fois où il existe
 * sous cette forme. L'appelant le transmet au client et l'oublie.
 */
export async function ouvrirSession(
  db: PrismaClient,
  params: {
    readonly userId: string;
    readonly device?: string;
    readonly ipAddress?: string;
    /** Rattache à une family existante lors d'une rotation. */
    readonly family?: string;
  },
): Promise<{ jeton: string; sessionId: string; family: string }> {
  const jeton = nouveauJeton();
  const family = params.family ?? crypto.randomUUID();
  const session = await db.session.create({
    data: {
      userId: params.userId,
      tokenHash: empreinteJeton(jeton),
      family,
      ...(params.device !== undefined ? { device: params.device } : {}),
      ...(params.ipAddress !== undefined ? { ipAddress: params.ipAddress } : {}),
      expiresAt: new Date(Date.now() + DUREE_SESSION_MS),
    },
  });
  return { jeton, sessionId: session.id, family };
}

/**
 * Vérifie un jeton et rend l'identité.
 *
 * Rend `null` au lieu de lever : c'est l'appelant qui décide si l'absence
 * d'identité est une erreur. Une route publique consultée par une visiteuse
 * *(F0.10)* n'a pas à traiter une exception.
 */
export async function verifierJeton(db: PrismaClient, jeton: string): Promise<Identite | null> {
  const session = await db.session.findUnique({
    where: { tokenHash: empreinteJeton(jeton) },
    select: { id: true, userId: true, expiresAt: true, revokedAt: true, family: true },
  });
  if (!session) return null;
  if (session.revokedAt !== null) {
    // Un jeton révoqué qui réapparaît est le signe d'un vol : on révoque
    // TOUTE la family, pas seulement celui-ci (F0.2).
    await revoquerFamille(db, session.family);
    return null;
  }
  if (session.expiresAt.getTime() <= Date.now()) return null;
  return { userId: session.userId, sessionId: session.id };
}

export async function revoquerSession(db: PrismaClient, sessionId: string): Promise<void> {
  await db.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Révoque toute une chaîne de rotation — la réaction à une réutilisation de jeton. */
export async function revoquerFamille(db: PrismaClient, family: string): Promise<number> {
  const { count } = await db.session.updateMany({
    where: { family, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return count;
}

/** Lit un en-tête `Authorization: Bearer …`. */
export function jetonDepuisEnTete(enTete: string | undefined): string | null {
  if (!enTete) return null;
  const [schema, valeur] = enTete.split(' ');
  return schema?.toLowerCase() === 'bearer' && valeur ? valeur : null;
}

/** Exige une identité. À utiliser dans une route qui n'a pas de sens sans compte. */
export function exigerIdentite(identite: Identite | null | undefined): Identite {
  if (!identite) throw erreurs.nonAuthentifie();
  return identite;
}

// ═══════════════════════════════════════════════════════════════════════════
// F0.2 — rotation, plafond, fenêtre de confiance
//
// ⚠ SQUELETTE. Les corps arrivent à l'étape `backend`. Ce qui est écrit ici,
//   ce sont les SIGNATURES et les raisons — pour que l'étape backend n'ait
//   plus à rouvrir la conception.
//
// ⚠ DETTE CONNUE, à solder dans le MÊME commit que `rafraichirSession` :
//   `verifierJeton` ci-dessus appelle `revoquerFamille` depuis un hook global
//   et NON AUTHENTIFIÉ. N'importe qui détenant un jeton mort — un journal, un
//   vieux téléphone revendu — coupe ainsi toutes les sessions de la victime.
//   Elle doit devenir une LECTURE PURE : le cas « révoqué » rend `null`,
//   exactement comme le cas « expiré » *(invariant I-3, défaut D-A)*.
// ═══════════════════════════════════════════════════════════════════════════

/** Marque un chemin que l'étape `backend` doit écrire. */
function nonImplemente(quoi: string): never {
  throw new Error(`F0.2 — ${quoi} n'est pas encore implémenté (étape backend).`);
}

/** Ce que la rotation rend au client quand elle réussit. */
export interface SecretsSession {
  readonly jetonAcces: string;
  readonly expireLe: number;
  readonly jetonRafraichissement: string;
  readonly rafraichissementExpireLe: number;
  readonly sessionId: string;
}

/**
 * Les trois issues d'un échec de rotation.
 *
 * **Elles sont un type et non un `throw`, et c'est le point de cette
 * déclaration.** La spéc §5.5 décrit quatre issues, et prévient que c'est
 * exactement là qu'une implémentation bâcle : elle en traite deux et laisse
 * les autres tomber dans un `else` qui révoque — ou pire, qui accepte. Une
 * union discriminée force le compilateur à exiger les trois branches.
 *
 * `inconnu` couvre le jeton mal formé ET le secret introuvable : la spéc les
 * veut **indifférenciés**, et surtout **sans aucune écriture** *(I-4)*. Les
 * distinguer renseignerait un attaquant sur ce qu'il vient de deviner.
 */
export type EchecRotation =
  { readonly quoi: 'inconnu' } | { readonly quoi: 'expiree' } | { readonly quoi: 'reutilisation' };

export type ResultatRotation =
  | { readonly ok: true; readonly secrets: SecretsSession }
  | { readonly ok: false; readonly echec: EchecRotation };

/**
 * Échange un jeton de rafraîchissement contre le couple suivant.
 *
 * **Le cœur de F0.2.** Le déroulé, en prose, parce que c'est l'arbre de
 * décision qui compte *(§5)* :
 *
 *   1. découper `v1.<génération>.<secret>` — trois parties, sinon `inconnu` ;
 *   2. chercher la session par `sha256(secret)` — rien, donc `inconnu`, et
 *      AUCUNE écriture ;
 *   3. tenter un `UPDATE … WHERE generation = <présentée>` — une seule
 *      écriture, atomique, gardée par la génération *(§6.2)* ;
 *   4. une ligne touchée : j'ai gagné la course ;
 *   5. zéro ligne : relire et décider entre révoquée/expirée, grâce,
 *      réutilisation, et génération supérieure.
 *
 * **Compare-and-swap, jamais `SELECT … FOR UPDATE`.** Un verrou de ligne exige
 * une transaction interactive, donc une connexion du pool tenue pendant tout
 * l'aller-retour — pour une route appelée toutes les quinze minutes par
 * appareil. Et `idempotence.ts` dit déjà l'inverse en toutes lettres : c'est la
 * base qui arbitre la course, pas nous.
 *
 * **Le secret ne tourne PAS ; seule la génération tourne** *(D2)*. C'est
 * contre-intuitif et la première conception s'y est trompée : avec un secret
 * tournant, un vieux secret serait indiscernable d'un secret inventé, et
 * révoquer sur cette base rouvrirait le déni de service D-A.
 */
export function rafraichirSession(
  _db: PrismaClient,
  _jetonRafraichissement: string,
): Promise<ResultatRotation> {
  return nonImplemente('rafraichirSession');
}

/**
 * Émet un jeton d'accès pour une session, et purge les jetons expirés de
 * cette session au passage *(§7)*.
 *
 * **La purge est opportuniste, pas une tâche récurrente** : une ou deux
 * lignes, aucun balayage. Le dépôt n'a ni cron ni file récurrente, et F0.2 ne
 * crée pas cette infrastructure. La validité n'est de toute façon jamais
 * portée par la purge — toujours par `expiresAt` et `revokedAt`. Une table non
 * purgée reste correcte, seulement plus grosse.
 *
 * `access_token` ne porte **pas** de `revokedAt` : sa validité se lit par
 * jointure sur la session, donc révoquer une session invalide tous ses jetons
 * d'accès sans écriture et sans délai *(I-9)*. C'est ce qui rend tenable le
 * choix d'un jeton opaque vérifié en base.
 */
export function emettreJetonAcces(
  _db: PrismaClient,
  _sessionId: string,
): Promise<{ jeton: string; expireLe: number }> {
  return nonImplemente('emettreJetonAcces');
}

/**
 * Révoque toutes les sessions d'un compte, sauf celle qu'on épargne.
 *
 * **Remplace `revoquerFamille`** *(§10)* : la fonction existe déjà plus haut,
 * seul son critère change — `family` devient `userId`, parce que la famille
 * EST la session désormais. L'ancienne disparaîtra quand `verifierJeton`
 * cessera de l'appeler.
 *
 * `saufSessionId` n'est pas un confort : « Déconnecter tous les autres
 * appareils » doit épargner l'appareil courant *(RG-8)*. Purger ses vieux
 * téléphones ne doit pas renvoyer à l'écran de connexion.
 */
export function revoquerToutesLesSessions(
  _db: PrismaClient,
  _userId: string,
  _options?: { readonly saufSessionId?: string; readonly motif?: string },
): Promise<number> {
  return nonImplemente('revoquerToutesLesSessions');
}

/**
 * Applique le plafond de cinq sessions vivantes — à appeler **à l'ouverture**
 * d'une session, jamais à la rotation *(D9)*.
 *
 * Une rotation ne crée pas de session, elle en fait avancer une : y appliquer
 * le plafond couperait un appareil toutes les quinze minutes.
 *
 * **Une boucle « tant que », pas un « si ».** Deux connexions simultanées
 * peuvent toutes deux voir quatre sessions vivantes et en créer une chacune :
 * on se retrouve à six. Formulée « tant qu'il y en a trop, couper », la règle
 * résorbe le dépassement à l'ouverture suivante au lieu de l'installer. On ne
 * verrouille pas pour autant — un compte à six sessions pendant quelques
 * minutes n'est pas un problème de sécurité, et un verrou sur le compte à
 * chaque connexion coûterait bien plus qu'il ne rapporte *(I-11)*.
 *
 * `lastUsedAt` à `NULL` compte comme la plus ancienne : une session jamais
 * rafraîchie n'a pas encore servi.
 */
export function appliquerPlafondSessions(_db: PrismaClient, _userId: string): Promise<number> {
  return nonImplemente('appliquerPlafondSessions');
}

/**
 * Ouvre la fenêtre de confiance sur UNE session, et rend sa fin *(D10)*.
 *
 * Portée par la **session**, jamais par le compte *(I-12)* : prouver son
 * identité sur un téléphone n'autorise rien sur la tablette.
 */
export function marquerReverifiee(_db: PrismaClient, _sessionId: string): Promise<number> {
  return nonImplemente('marquerReverifiee');
}

/**
 * Exige une preuve d'identité récente. Le pendant d'`exigerIdentite`, pour les
 * actions importantes *(R-C17, D10)*.
 *
 * **Elle garde la coupure d'UN SEUL appareil autant que « tout
 * déconnecter »** : sans cela, un voleur détenant une session couperait la
 * propriétaire ligne par ligne et arriverait au même résultat.
 *
 * **La fenêtre n'est jamais prolongée par l'usage** *(RG-13)*. Un jeton qui
 * tourne toutes les quinze minutes repousserait sinon une fenêtre de dix
 * minutes indéfiniment, et la preuve ne prouverait plus rien.
 *
 * F0.2 fournit le mécanisme ; le paiement, le retrait et le changement
 * d'adresse le brancheront chacun dans leur propre sprint.
 */
export function exigerReverification(_db: PrismaClient, _identite: Identite): Promise<void> {
  return nonImplemente('exigerReverification');
}

// Les durées vivent dans `@jp/contracts` — mêmes valeurs pour le serveur et
// les deux clients. `DUREE_SESSION_MS` en haut de ce fichier les précède et
// les duplique déjà ; ne pas en ajouter une troisième copie ici.
void auth.ACCESS_TTL_MS;
