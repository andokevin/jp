/**
 * Sessions et garde de route — S3.3 · R-C · F0.2
 *
 * Aucun secret n'est **jamais** stocké en clair : seule son empreinte SHA-256
 * l'est. Une fuite de la base ne donne donc aucune session utilisable.
 *
 * **Deux secrets, deux durées, deux tables** *(F0.2, décision D1)* :
 *
 *   · le JETON D'ACCÈS — présenté à chaque requête, 15 min, table
 *     `access_token`. Il circule beaucoup, donc il expire vite.
 *   · le JETON DE RAFRAÎCHISSEMENT — `v1.<génération>.<secret>`, 90 jours
 *     glissants, colonne `session.refresh_secret_hash`. Il ne circule que vers
 *     une seule route.
 *
 * La scission ne fait gagner aucune requête : elle réduit la SURFACE. On
 * remplace « un secret de 90 jours vu dix mille fois » par « un secret de
 * 90 jours vu cent fois, plus un secret de 15 minutes vu dix mille fois ».
 *
 * Une SESSION est **un appareil**, une ligne, qui survit à toutes les
 * rotations : le secret est stable, seule la génération tourne *(D2)*.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { PrismaClient } from '../genere/prisma/client.js';
import { erreurs } from './erreurs.js';
import { auth } from '@jp/contracts';
import { dureeJetonAcces } from './config.js';

/** Échéance glissante du rafraîchissement. Repoussée à chaque rotation *(D4)*. */
export const DUREE_SESSION_MS = auth.SESSION_TTL_MS;

export interface Identite {
  readonly userId: string;
  /** L'identifiant de la session d'APPAREIL, pas d'une ligne de jeton. */
  readonly sessionId: string;
}

export function empreinteJeton(jeton: string): string {
  return createHash('sha256').update(jeton).digest('hex');
}

/** Un secret opaque de 32 octets. Hors de portée d'une recherche exhaustive. */
export function nouveauJeton(): string {
  return randomBytes(32).toString('base64url');
}

// ═══════════════════════════════════════════════════════════════════════════
// Le format du jeton de rafraîchissement — `v1.<génération>.<secret>`
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Assemble le jeton rendu au client.
 *
 * La génération voyage dans le jeton pour une seule raison : sans elle, le
 * serveur ne sait pas LAQUELLE le client croit détenir, donc ne peut rien
 * détecter. Le préfixe `v1` distingue sans ambiguïté un jeton F0.2 d'un jeton
 * F0.1, qui ne contient aucun point.
 *
 * **L'identifiant de session n'y est PAS** : l'empreinte du secret est déjà
 * unique, elle suffit à trouver la ligne. L'ajouter offrirait une surface de
 * ciblage — c'est le même identifiant qu'accepte `DELETE /identite/sessions/:id`.
 */
export function formaterJetonRafraichissement(generation: number, secret: string): string {
  return `v1.${generation}.${secret}`;
}

/**
 * Découpe un jeton de rafraîchissement, ou rend `null`.
 *
 * Rend `null` plutôt que de lever : un jeton mal formé doit produire un 401
 * indifférencié **sans aucune écriture** *(invariant I-4)*, pas une exception
 * qu'un appelant pourrait distinguer d'un secret inconnu.
 */
export function decouperJetonRafraichissement(
  jeton: string,
): { generation: number; secret: string } | null {
  const parts = jeton.split('.');
  if (parts.length !== 3) return null;
  const [version, generationBrute, secret] = parts;
  if (version !== 'v1' || !generationBrute || !secret) return null;
  // `[1-9][0-9]*` : pas de zéro initial, pas de génération 0. Le compteur part
  // à 1, donc `v1.0.…` et `v1.007.…` sont fabriqués à la main.
  if (!/^[1-9][0-9]*$/.test(generationBrute)) return null;
  const generation = Number(generationBrute);
  if (!Number.isSafeInteger(generation)) return null;
  return { generation, secret };
}

// ═══════════════════════════════════════════════════════════════════════════
// Ouverture d'une session
// ═══════════════════════════════════════════════════════════════════════════

/** Ce que l'ouverture et la rotation rendent au client. */
export interface SecretsSession {
  readonly jetonAcces: string;
  readonly expireLe: number;
  readonly jetonRafraichissement: string;
  readonly rafraichissementExpireLe: number;
  readonly sessionId: string;
}

/**
 * Applique le plafond de cinq sessions vivantes *(RG-11, décision D9)*.
 *
 * Appelée à l'OUVERTURE d'une session, **jamais à la rotation** : une rotation
 * ne crée pas de session, elle en fait avancer une. L'y appliquer couperait un
 * appareil toutes les quinze minutes.
 *
 * **Une boucle « tant que », pas un « si ».** Deux connexions simultanées
 * peuvent toutes deux voir quatre sessions vivantes et en créer une chacune :
 * on se retrouve à six. Formulée « tant qu'il y en a trop, couper », la règle
 * résorbe le dépassement à l'ouverture suivante au lieu de l'installer. **On ne
 * verrouille pas pour autant** : un compte à six sessions pendant quelques
 * minutes n'est pas un problème de sécurité, et un verrou sur le compte à
 * chaque connexion coûterait bien plus qu'il ne rapporte *(I-11)*.
 *
 * `lastUsedAt` à `null` est évincé EN PREMIER : une session jamais rafraîchie
 * n'a pas encore servi. `nulls: 'first'` le dit à Prisma ; sans lui,
 * PostgreSQL range les nuls en dernier sur un tri ascendant, et on évincerait
 * la plus récemment utilisée.
 *
 * @returns le nombre de sessions coupées.
 */
export async function appliquerPlafondSessions(db: PrismaClient, userId: string): Promise<number> {
  const vivantes = await db.session.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true },
    orderBy: { lastUsedAt: { sort: 'asc', nulls: 'first' } },
  });

  const enTrop = vivantes.length - (auth.MAX_LIVE_SESSIONS - 1);
  if (enTrop <= 0) return 0;

  const aCouper = vivantes.slice(0, enTrop).map((s) => s.id);
  const { count } = await db.session.updateMany({
    where: { id: { in: aCouper }, revokedAt: null },
    data: { revokedAt: new Date(), revokedReason: 'plafond' },
  });
  return count;
}

/**
 * Ouvre une session sur un appareil et rend les DEUX secrets en clair — la
 * seule fois où ils existent sous cette forme *(invariant I-1)*.
 *
 * Le plafond est appliqué AVANT la création, et `MAX_LIVE_SESSIONS - 1` est la
 * cible : on fait de la place pour celle qu'on s'apprête à ouvrir.
 */
export async function ouvrirSession(
  db: PrismaClient,
  params: {
    readonly userId: string;
    readonly device?: string;
    readonly ipAddress?: string;
  },
): Promise<SecretsSession> {
  await appliquerPlafondSessions(db, params.userId);

  const secret = nouveauJeton();
  const maintenant = Date.now();
  const session = await db.session.create({
    data: {
      userId: params.userId,
      refreshSecretHash: empreinteJeton(secret),
      generation: 1,
      // `family` survit à M1 mais ne porte plus rien : la famille EST la
      // session. On y met un identifiant neuf pour satisfaire le NOT NULL,
      // jusqu'à ce que M2 retire la colonne.
      family: randomUUID(),
      ...(params.device !== undefined ? { device: params.device } : {}),
      ...(params.ipAddress !== undefined ? { ipAddress: params.ipAddress } : {}),
      expiresAt: new Date(maintenant + DUREE_SESSION_MS),
      absoluteExpiresAt: new Date(maintenant + auth.REFRESH_ABSOLUTE_TTL_MS),
    },
  });

  const acces = await emettreJetonAcces(db, session.id);
  return {
    jetonAcces: acces.jeton,
    expireLe: acces.expireLe,
    jetonRafraichissement: formaterJetonRafraichissement(1, secret),
    rafraichissementExpireLe: session.expiresAt.getTime(),
    sessionId: session.id,
  };
}

/**
 * Émet un jeton d'accès pour une session, et purge au passage les jetons
 * expirés de CETTE session *(§7)*.
 *
 * **La purge est opportuniste, pas une tâche récurrente** : une ou deux lignes,
 * aucun balayage. Le dépôt n'a ni cron ni file récurrente, et F0.2 n'en crée
 * pas. La validité n'est de toute façon jamais portée par la purge — toujours
 * par `expiresAt` et `revokedAt`. Une table non purgée reste correcte,
 * seulement plus grosse.
 */
export async function emettreJetonAcces(
  db: PrismaClient,
  sessionId: string,
): Promise<{ jeton: string; expireLe: number }> {
  const jeton = nouveauJeton();
  const expireLe = Date.now() + dureeJetonAcces();

  await db.accessToken.create({
    data: { sessionId, tokenHash: empreinteJeton(jeton), expiresAt: new Date(expireLe) },
  });

  await db.accessToken.deleteMany({
    where: { sessionId, expiresAt: { lte: new Date() } },
  });

  return { jeton, expireLe };
}

// ═══════════════════════════════════════════════════════════════════════════
// Vérification — une LECTURE PURE
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Vérifie un jeton d'accès et rend l'identité.
 *
 * **Cette fonction n'écrit JAMAIS en base** *(invariant I-3)*, et c'est la
 * correction du défaut D-A. Elle est appelée par un hook `onRequest` global et
 * NON AUTHENTIFIÉ : elle s'exécute sur toute requête, avec ou sans compte. La
 * version précédente révoquait toute une famille dès qu'un jeton révoqué
 * réapparaissait — donc quiconque mettait la main sur un jeton mort (un
 * journal, un vieux téléphone revendu) coupait toutes les sessions de la
 * victime en une requête, sans compte. Un hook global qui écrit sur
 * présentation d'un secret quelconque est un amplificateur.
 *
 * Le cas « révoqué » rend maintenant `null`, exactement comme « expiré ».
 *
 * **La validité du jeton d'accès se lit PAR JOINTURE sur la session**
 * *(invariant I-9)* : `access_token` ne porte pas de `revokedAt`. Révoquer une
 * session invalide donc tous ses jetons d'accès sans écriture supplémentaire
 * et sans délai — c'est ce qui rend la révocation immédiate, et c'est le
 * parcours « une employée part » qui l'exige.
 *
 * Rend `null` au lieu de lever : c'est l'appelant qui décide si l'absence
 * d'identité est une erreur. Une visiteuse qui parcourt le catalogue *(F0.10)*
 * n'a pas à recevoir 401.
 */
export async function verifierJeton(db: PrismaClient, jeton: string): Promise<Identite | null> {
  const maintenant = new Date();
  const ligne = await db.accessToken.findUnique({
    where: { tokenHash: empreinteJeton(jeton) },
    select: {
      expiresAt: true,
      session: {
        select: { id: true, userId: true, expiresAt: true, revokedAt: true },
      },
    },
  });

  if (!ligne) return null;
  if (ligne.expiresAt <= maintenant) return null;

  const session = ligne.session;
  if (session.revokedAt !== null) return null;
  if (session.expiresAt <= maintenant) return null;

  return { userId: session.userId, sessionId: session.id };
}

// ═══════════════════════════════════════════════════════════════════════════
// Révocation
// ═══════════════════════════════════════════════════════════════════════════

export async function revoquerSession(
  db: PrismaClient,
  sessionId: string,
  motif = 'utilisateur',
): Promise<number> {
  const { count } = await db.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date(), revokedReason: motif },
  });
  return count;
}

/**
 * Révoque toutes les sessions d'un compte, sauf celle qu'on épargne.
 *
 * Remplace `revoquerFamille` : la famille EST la session désormais, donc le
 * critère devient `userId`.
 *
 * `saufSessionId` n'est pas un confort : « Déconnecter tous les autres
 * appareils » doit épargner l'appareil courant *(RG-8)*. Purger ses vieux
 * téléphones ne doit pas renvoyer à l'écran de connexion.
 */
export async function revoquerToutesLesSessions(
  db: PrismaClient,
  userId: string,
  options: { readonly saufSessionId?: string; readonly motif?: string } = {},
): Promise<number> {
  const { count } = await db.session.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(options.saufSessionId !== undefined ? { id: { not: options.saufSessionId } } : {}),
    },
    data: { revokedAt: new Date(), revokedReason: options.motif ?? 'partout' },
  });
  return count;
}

// ═══════════════════════════════════════════════════════════════════════════
// La rotation — le cœur de F0.2
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Les trois issues d'un échec de rotation.
 *
 * **Un type et non un `throw`, et c'est le point de cette déclaration.** La
 * spéc §5.5 décrit quatre issues et prévient que c'est exactement là qu'une
 * implémentation bâcle : elle en traite deux et laisse les autres tomber dans
 * un `else` qui révoque — ou pire, qui accepte. Une union discriminée force le
 * compilateur à exiger les branches.
 *
 * `inconnu` couvre le jeton mal formé ET le secret introuvable : la spéc les
 * veut **indifférenciés**, et surtout **sans aucune écriture** *(I-4)*.
 */
export type EchecRotation =
  | { readonly quoi: 'inconnu' }
  | { readonly quoi: 'expiree' }
  | { readonly quoi: 'reutilisation'; readonly sessionId: string; readonly userId: string };

export type ResultatRotation =
  | { readonly ok: true; readonly secrets: SecretsSession }
  | { readonly ok: false; readonly echec: EchecRotation };

/**
 * Échange un jeton de rafraîchissement contre le couple suivant.
 *
 * L'ordre exact, parce que c'est l'arbre de décision qui compte :
 *
 *   1. découper `v1.<génération>.<secret>` — sinon `inconnu`, sans écriture ;
 *   2. chercher la session par `sha256(secret)` — rien, donc `inconnu`, **sans
 *      écriture** *(I-4)*. AUCUNE décision de révocation n'est prise avant que
 *      le secret soit authentifié : c'est ce qui rend la révocation non
 *      déclenchable par un tiers ;
 *   3. tenter la rotation par une écriture unique et conditionnelle ;
 *   4. une ligne touchée → j'ai gagné la course ;
 *   5. zéro ligne → relire et arbitrer les quatre cas.
 *
 * **Compare-and-swap, jamais `SELECT … FOR UPDATE`.** Un verrou de ligne exige
 * une transaction interactive, donc une connexion du pool tenue pendant tout
 * l'aller-retour, pour une route appelée toutes les quinze minutes par
 * appareil. Et `idempotence.ts` dit déjà l'inverse en toutes lettres : c'est la
 * base qui arbitre la course, pas nous *(I-6)*.
 *
 * **La rotation est idempotente gratuitement** : deux requêtes concurrentes
 * reçoivent le MÊME jeton de rafraîchissement — non parce qu'on a mis une
 * réponse en cache, mais parce que le secret n'a pas changé et que la
 * génération est la même. En revanche elles reçoivent deux jetons d'ACCÈS
 * distincts, tous deux valides ; ce n'est pas une anomalie *(§6.3)*.
 */
export async function rafraichirSession(
  db: PrismaClient,
  jetonRafraichissement: string,
): Promise<ResultatRotation> {
  const decoupe = decouperJetonRafraichissement(jetonRafraichissement);
  if (!decoupe) return { ok: false, echec: { quoi: 'inconnu' } };

  const empreinte = empreinteJeton(decoupe.secret);
  const session = await db.session.findUnique({
    where: { refreshSecretHash: empreinte },
    select: { id: true, userId: true },
  });
  // Secret inventé : aucune ligne, aucune écriture, 401 indifférencié. C'est
  // précisément le déni de service D-A qu'on ferme.
  if (!session) return { ok: false, echec: { quoi: 'inconnu' } };

  const maintenant = new Date();
  const nouvelleExpiration = new Date(Date.now() + DUREE_SESSION_MS);

  // ── L'écriture unique, atomique, gardée par la génération présentée ──────
  //
  // `expiresAt` est repoussée mais bornée par `absoluteExpiresAt` : c'est le
  // `LEAST(now() + 90j, absolute_expires_at)` de la spéc, écrit ici en deux
  // temps parce que Prisma ne sait pas comparer deux colonnes dans un `data`.
  // La borne est appliquée juste après, sur la valeur relue.
  const { count } = await db.session.updateMany({
    where: {
      id: session.id,
      generation: decoupe.generation,
      revokedAt: null,
      expiresAt: { gt: maintenant },
      absoluteExpiresAt: { gt: maintenant },
    },
    data: {
      generation: { increment: 1 },
      graceUntil: new Date(Date.now() + auth.REFRESH_GRACE_MS),
      expiresAt: nouvelleExpiration,
      lastUsedAt: maintenant,
    },
  });

  if (count === 1) {
    // On RELIT la génération au lieu de calculer `decoupe.generation + 1`, et
    // ce n'est pas de la prudence gratuite : c'est le choix correct, pour une
    // raison qui ne se voit pas.
    //
    // Entre notre UPDATE et cette lecture, une troisième requête peut avoir
    // tourné à son tour. Si l'on rendait la valeur CALCULÉE, le client
    // repartirait avec une génération déjà dépassée — et son prochain
    // rafraîchissement, s'il tombe après les 60 s de grâce, serait lu comme une
    // RÉUTILISATION et couperait sa session. En relisant, on rend toujours la
    // génération courante, donc un jeton qui marche.
    const apres = await db.session.findUniqueOrThrow({
      where: { id: session.id },
      select: { generation: true, expiresAt: true, absoluteExpiresAt: true },
    });

    // La borne absolue, appliquée après coup. Une échéance glissante qui
    // dépasserait le plafond rendrait le plafond décoratif (D4).
    let rafraichissementExpireLe = apres.expiresAt.getTime();
    if (rafraichissementExpireLe > apres.absoluteExpiresAt.getTime()) {
      rafraichissementExpireLe = apres.absoluteExpiresAt.getTime();
      await db.session.update({
        where: { id: session.id },
        data: { expiresAt: apres.absoluteExpiresAt },
      });
    }

    const acces = await emettreJetonAcces(db, session.id);
    return {
      ok: true,
      secrets: {
        jetonAcces: acces.jeton,
        expireLe: acces.expireLe,
        jetonRafraichissement: formaterJetonRafraichissement(apres.generation, decoupe.secret),
        rafraichissementExpireLe,
        sessionId: session.id,
      },
    };
  }

  // ── Zéro ligne touchée : on relit, et on traite LES QUATRE cas ───────────
  const etat = await db.session.findUnique({
    where: { id: session.id },
    select: {
      id: true,
      userId: true,
      generation: true,
      graceUntil: true,
      revokedAt: true,
      expiresAt: true,
      absoluteExpiresAt: true,
    },
  });
  if (!etat) return { ok: false, echec: { quoi: 'inconnu' } };

  // Cas 1 — session close, ou l'une des deux échéances dépassée.
  if (
    etat.revokedAt !== null ||
    etat.expiresAt <= maintenant ||
    etat.absoluteExpiresAt <= maintenant
  ) {
    return { ok: false, echec: { quoi: 'expiree' } };
  }

  // Cas 2 — génération SUPÉRIEURE à la courante. Un client légitime ne
  // présente jamais une génération que le serveur n'a pas émise.
  //
  // L'ignorer rendrait le compteur DÉCOUVRABLE : un voleur détenant le secret
  // essaierait 10 000 (« trop haute », sans effet), puis 5 000, puis
  // descendrait — et comme une valeur trop haute ne coûte rien, il ne
  // franchirait jamais la courante par le bas et finirait par tomber dessus
  // exactement. Toute la détection de réutilisation serait défaite (D2).
  if (decoupe.generation > etat.generation) {
    await revoquerSession(db, etat.id, 'reutilisation');
    return { ok: false, echec: { quoi: 'expiree' } };
  }

  // Cas 3 — génération inférieure, mais dans la GRÂCE : concurrence bénigne.
  //
  // On rend la génération COURANTE, sans incrémenter et **sans repousser la
  // grâce** (D3). Sinon un client coincé en boucle de rafraîchissement
  // prolongerait indéfiniment sa propre tolérance, et un jeton volé resterait
  // acceptable aussi longtemps que la boucle dure.
  //
  // Le critère est le TEMPS, pas l'écart de génération : formulée « la
  // génération précédente est acceptée », la règle produirait de faux vols dès
  // trois requêtes concurrentes, la dernière arrivant avec un écart de 2.
  if (etat.graceUntil !== null && maintenant < etat.graceUntil) {
    const acces = await emettreJetonAcces(db, etat.id);
    return {
      ok: true,
      secrets: {
        jetonAcces: acces.jeton,
        expireLe: acces.expireLe,
        jetonRafraichissement: formaterJetonRafraichissement(etat.generation, decoupe.secret),
        rafraichissementExpireLe: etat.expiresAt.getTime(),
        sessionId: etat.id,
      },
    };
  }

  // Cas 4 — génération périmée HORS grâce : deux copies du jeton existent.
  // C'est le signe d'un vol. On révoque CETTE session, et elle seule : jamais
  // les autres appareils, jamais le compte (I-10, RG-4).
  await revoquerSession(db, etat.id, 'reutilisation');
  return {
    ok: false,
    echec: { quoi: 'reutilisation', sessionId: etat.id, userId: etat.userId },
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// La fenêtre de confiance — R-C17, décision D10
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Ouvre la fenêtre de confiance sur UNE session, et rend sa fin.
 *
 * Portée par la **session**, jamais par le compte *(I-12)* : prouver son
 * identité sur un téléphone n'autorise rien sur la tablette.
 */
export async function marquerReverifiee(db: PrismaClient, sessionId: string): Promise<number> {
  const maintenant = new Date();
  await db.session.update({ where: { id: sessionId }, data: { reverifiedAt: maintenant } });
  return maintenant.getTime() + auth.REVERIFICATION_WINDOW_MS;
}

/**
 * Exige une preuve d'identité récente. Le pendant d'`exigerIdentite`, pour les
 * actions importantes.
 *
 * Une session ouverte prouve qu'on s'est authentifié UN JOUR. Elle ne prouve
 * pas que la personne devant l'écran est toujours la propriétaire du compte —
 * un téléphone déverrouillé posé sur une table suffit à défaire l'hypothèse.
 *
 * **Elle garde la coupure d'UN SEUL appareil autant que « tout déconnecter »** :
 * sans cela, un voleur détenant une session couperait la propriétaire ligne par
 * ligne et arriverait au même résultat.
 *
 * **La fenêtre n'est jamais prolongée par l'usage** *(RG-13)*. Elle n'est lue
 * que depuis `reverifiedAt`, que seule `marquerReverifiee` écrit — une rotation
 * ne la touche pas. Un jeton qui tourne toutes les quinze minutes repousserait
 * sinon une fenêtre de dix minutes indéfiniment, et la preuve ne prouverait
 * plus rien.
 */
export async function fenetreConfianceOuverte(
  db: PrismaClient,
  sessionId: string,
): Promise<boolean> {
  const session = await db.session.findUnique({
    where: { id: sessionId },
    select: { reverifiedAt: true },
  });
  if (!session?.reverifiedAt) return false;
  return Date.now() - session.reverifiedAt.getTime() < auth.REVERIFICATION_WINDOW_MS;
}

// ═══════════════════════════════════════════════════════════════════════════
// Gardes de route
// ═══════════════════════════════════════════════════════════════════════════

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
