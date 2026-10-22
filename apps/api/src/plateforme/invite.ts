/**
 * La session invitée (F0.10) — émettre, reconnaître, rattacher
 *
 * Spec : `docs/specs/F0.10-invite.md` §3. Même discipline que les sessions de
 * compte (`auth.ts`) : le client reçoit un secret de 32 octets, la base n'en
 * garde que l'empreinte SHA-256 (D1).
 *
 * Dans la plateforme et non dans `modules/identite` : la garde d'accès
 * (`serveur.ts`) doit reconnaître un invité, et la plateforme n'importe aucun
 * module — la même raison qui y a mis `verifierJeton`.
 */
import { guest } from '@jp/contracts';
import { empreinteJeton, nouveauJeton } from './auth.js';
import type { PrismaClient } from '../genere/prisma/client.js';

export interface Invite {
  readonly guestSessionId: string;
}

/**
 * Crée une session invitée et rend le jeton EN CLAIR — la seule fois où il
 * existe sous cette forme.
 */
export async function creerSessionInvitee(
  db: PrismaClient,
  maintenant: number = Date.now(),
): Promise<{ readonly jeton: string; readonly expireLe: number }> {
  const jeton = nouveauJeton();
  const expireLe = maintenant + guest.GUEST_SESSION_TTL_MS;
  await db.guestSession.create({
    data: {
      tokenHash: empreinteJeton(jeton),
      createdAt: new Date(maintenant),
      expiresAt: new Date(expireLe),
    },
  });
  return { jeton, expireLe };
}

/**
 * Reconnaît un jeton invité : il existe, n'a pas expiré, n'a pas été repris.
 * `null` pour tout le reste, sans distinguer — dire « expiré » plutôt
 * qu'« inconnu » renseignerait qui essaie des jetons.
 */
export async function verifierJetonInvite(
  db: PrismaClient,
  jeton: string,
  maintenant: number = Date.now(),
): Promise<Invite | null> {
  if (!guest.guestToken.safeParse(jeton).success) return null;
  const ligne = await db.guestSession.findUnique({
    where: { tokenHash: empreinteJeton(jeton) },
    select: { id: true, expiresAt: true, attachedAt: true },
  });
  if (!ligne || ligne.attachedAt || ligne.expiresAt.getTime() <= maintenant) return null;
  return { guestSessionId: ligne.id };
}

/**
 * Fait passer au compte les réservations vivantes d'une session invitée, et
 * marque la session reprise (RI-4). Rend le nombre de réservations passées,
 * ou `null` si le jeton ne désigne aucune session reprenable (inconnu,
 * expiré, déjà repris) — distinct de « reprise, mais rien à passer » (0).
 *
 * **Une transaction, la session verrouillée** (`FOR UPDATE`) : deux
 * connexions simultanées avec le même jeton — deux appareils, ou une requête
 * rejouée — ne peuvent pas rattacher chacune. La seconde attend la première,
 * relit `attached_at` posé, et rend 0.
 *
 * Seules `active` et `queued` passent : une réservation consommée, expirée ou
 * annulée est de l'historique — la réécrire au nom du compte changerait
 * « qui avait réservé » après coup.
 *
 * Revue F1.10 (RR-4, une réservation par porteur et par variante) : sur une
 * variante où le compte a déjà la sienne, celle de l'invité **reste à la
 * session** et s'éteindra seule (expiration, ou file jamais servie) — le
 * compte n'en porte jamais deux. Les variantes concernées sont verrouillées
 * d'abord, dans l'ordre des identifiants : même ordre que le moteur de
 * réservation (la variante, puis ses réservations), pas d'interblocage.
 */
export async function rattacherInvite(
  db: PrismaClient,
  jeton: string,
  userId: string,
  maintenant: number = Date.now(),
): Promise<number | null> {
  if (!guest.guestToken.safeParse(jeton).success) return null;
  const empreinte = empreinteJeton(jeton);
  // L'horloge de l'APPLICATION, comme `verifierJetonInvite` : avec `now()`
  // de la base, un écart d'horloge ferait accepter par la garde un jeton que
  // le rattachement refuserait, ou l'inverse.
  const instant = new Date(maintenant);
  return db.$transaction(async (tx) => {
    const lignes = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM guest_session
      WHERE token_hash = ${empreinte} AND attached_at IS NULL AND expires_at > ${instant}
      FOR UPDATE`;
    const session = lignes[0];
    if (!session) return null;

    // Les deux colonnes dans le MÊME `UPDATE` : `reservation_porteur_unique`
    // est vérifié sur la ligne finale — un porteur, jamais deux ni zéro.
    await tx.$queryRaw`
      SELECT v.id FROM variant v
       WHERE v.id IN (SELECT variant_id FROM reservation
                       WHERE guest_session_id = ${session.id}::uuid
                         AND status IN ('active', 'queued'))
       ORDER BY v.id
         FOR UPDATE`;
    const count = await tx.$executeRaw`
      UPDATE reservation r SET user_id = ${userId}::uuid, guest_session_id = NULL
       WHERE r.guest_session_id = ${session.id}::uuid
         AND r.status IN ('active', 'queued')
         AND NOT EXISTS (SELECT 1 FROM reservation c
                          WHERE c.user_id = ${userId}::uuid
                            AND c.variant_id = r.variant_id
                            AND c.status IN ('active', 'queued'))`;
    await tx.guestSession.update({
      where: { id: session.id },
      data: { attachedUserId: userId, attachedAt: instant },
    });
    return count;
  });
}
