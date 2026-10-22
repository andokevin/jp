/**
 * Notification — poussée sur le téléphone (F13.3, lot MVP 3)
 *
 * Spec : docs/specs/F13.3-push.md. Chaque notification in-app (la boîte,
 * lot MVP 3) est aussi poussée sur les appareils du compte, par le service
 * push d'Expo — qui relaie à FCM (Android) et APNs (iOS).
 *
 * Ordre d'exécution d'un passage (`pousser`, toutes les 30 s) :
 *   1. réserver les notifications pas encore poussées (`sent_at` posé AVANT
 *      l'envoi, `SKIP LOCKED`) : une notification part au plus une fois ;
 *   2. lire les jetons de leurs destinataires ;
 *   3. envoyer par paquets de 100 (la limite d'Expo) ;
 *   4. retirer les jetons qu'Expo dit morts (`DeviceNotRegistered`).
 * Une notification manquée sur le téléphone reste dans la boîte : mieux vaut
 * une poussée perdue que deux.
 */
import type { notification as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';

export const URL_EXPO_PUSH = 'https://exp.host/--/api/v2/push/send';
/** Expo refuse plus de 100 messages par requête. */
export const PAQUET_PUSH = 100;
/** Une notification de plus d'un jour n'est plus poussée : elle attend dans la boîte. */
export const FRAICHEUR_PUSH_MS = 86_400_000;
const LOT_NOTIFICATIONS = 500;

export interface MessagePush {
  readonly to: string;
  readonly title: string;
  readonly body: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/** Le reçu d'un message, dans l'ordre des messages envoyés. */
export type RecuPush =
  { readonly ok: true } | { readonly ok: false; readonly appareilMort: boolean };

export interface FournisseurPush {
  envoyer(messages: readonly MessagePush[]): Promise<readonly RecuPush[]>;
}

/** Le service push d'Expo. `jetonAcces` : facultatif (sécurité renforcée d'Expo). */
export function expoPush(o: { readonly jetonAcces?: string; readonly fetch?: typeof fetch } = {}) {
  const f = o.fetch ?? fetch;
  const fournisseur: FournisseurPush = {
    async envoyer(messages) {
      const r = await f(URL_EXPO_PUSH, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          ...(o.jetonAcces ? { authorization: `Bearer ${o.jetonAcces}` } : {}),
        },
        body: JSON.stringify(
          messages.map((m) => ({ ...m, sound: 'default', channelId: 'default' })),
        ),
      });
      if (!r.ok) throw new Error(`Expo push a répondu ${r.status}`);
      const corps = (await r.json()) as {
        data?: { status?: string; details?: { error?: string } }[];
      };
      return messages.map((_, i): RecuPush => {
        const t = corps.data?.[i];
        return t?.status === 'ok'
          ? { ok: true }
          : { ok: false, appareilMort: t?.details?.error === 'DeviceNotRegistered' };
      });
    },
  };
  return fournisseur;
}

/**
 * `PUT /moi/notifications/appareil` — le jeton passe à ce compte et à cette
 * session (un seul propriétaire à la fois).
 */
export async function enregistrerAppareil(
  db: PrismaClient,
  qui: { readonly userId: string; readonly sessionId: string },
  saisie: contrat.PushToken,
  maintenant: Date = new Date(),
): Promise<{ readonly ok: true }> {
  const champs = { ...qui, platform: saisie.platform, lastSeenAt: maintenant };
  await db.pushToken.upsert({
    where: { token: saisie.token },
    create: { token: saisie.token, ...champs },
    update: champs,
  });
  return { ok: true };
}

/** À la déconnexion : l'appareil ne reçoit plus rien de CE compte. */
export async function retirerAppareil(
  db: PrismaClient,
  userId: string,
  token: string,
): Promise<{ readonly ok: true }> {
  await db.pushToken.deleteMany({ where: { token, userId } });
  return { ok: true };
}

export interface BilanPush {
  readonly notifications: number;
  readonly messages: number;
  readonly jetonsRetires: number;
  /** Paquets refusés par Expo (panne) : le travail le journalise. */
  readonly paquetsEchoues: number;
}

/** Un passage d'envoi (en-tête). */
export async function pousser(
  db: PrismaClient,
  fournisseur: FournisseurPush,
  maintenant: Date = new Date(),
): Promise<BilanPush> {
  const depuis = new Date(maintenant.getTime() - FRAICHEUR_PUSH_MS);
  // 1. Réservées avant l'envoi : au plus une fois.
  const reservees = await db.$queryRaw<
    { id: string; recipient_id: string; title: string; body: string; data: unknown }[]
  >`
    UPDATE notification n SET sent_at = ${maintenant}
     WHERE n.id IN (
       SELECT id FROM notification
        WHERE channel = 'in_app' AND sent_at IS NULL AND created_at > ${depuis}
        ORDER BY created_at
        LIMIT ${LOT_NOTIFICATIONS}
        FOR UPDATE SKIP LOCKED)
    RETURNING n.id, n.recipient_id, n.title, n.body, n.data`;
  if (reservees.length === 0) {
    return { notifications: 0, messages: 0, jetonsRetires: 0, paquetsEchoues: 0 };
  }

  // 2. Les appareils des destinataires, dont la session vit encore (D4).
  const jetons = await db.pushToken.findMany({
    where: {
      userId: { in: [...new Set(reservees.map((n) => n.recipient_id))] },
      session: { revokedAt: null, expiresAt: { gt: maintenant } },
    },
    select: { userId: true, token: true },
  });
  const parCompte = new Map<string, string[]>();
  for (const j of jetons) parCompte.set(j.userId, [...(parCompte.get(j.userId) ?? []), j.token]);

  const messages: MessagePush[] = reservees.flatMap((n) =>
    (parCompte.get(n.recipient_id) ?? []).map((to) => ({
      to,
      title: n.title,
      body: n.body,
      data: { notificationId: n.id, ...(n.data && typeof n.data === 'object' ? n.data : {}) },
    })),
  );

  // 3. Par paquets ; 4. les jetons morts retirés. Une panne d'Expo perd ce
  // paquet (la boîte le garde) sans arrêter les suivants.
  const morts: string[] = [];
  let paquetsEchoues = 0;
  for (let i = 0; i < messages.length; i += PAQUET_PUSH) {
    const paquet = messages.slice(i, i + PAQUET_PUSH);
    try {
      const recus = await fournisseur.envoyer(paquet);
      recus.forEach((r, k) => {
        if (!r.ok && r.appareilMort) morts.push(paquet[k]!.to);
      });
    } catch {
      paquetsEchoues += 1;
    }
  }
  if (morts.length > 0) await db.pushToken.deleteMany({ where: { token: { in: morts } } });
  return {
    notifications: reservees.length,
    messages: messages.length,
    jetonsRetires: morts.length,
    paquetsEchoues,
  };
}
