/**
 * F13.3 (lot MVP 3) — la logique pure de la poussée : testée sans téléphone.
 */
import { notification } from '@jp/contracts';

/**
 * L'identifiant du projet Expo, lu dans la configuration (`app.json` ›
 * `extra.eas.projectId`, posé par `eas init`). Absent : pas de jeton push
 * possible — l'application marche, sans poussée.
 */
export function projetExpo(config: unknown): string | null {
  const id = (config as { extra?: { eas?: { projectId?: unknown } } } | null)?.extra?.eas
    ?.projectId;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/** La plateforme telle que l'API l'attend ; une autre (web) : pas de poussée. */
export function plateformePush(os: string): notification.PushToken['platform'] | null {
  return (notification.PUSH_PLATFORMS as readonly string[]).includes(os)
    ? (os as notification.PushToken['platform'])
    : null;
}

/** Un jeton est-il bien un jeton Expo ? (le même motif que l'API) */
export const estJetonExpo = (t: string): boolean =>
  notification.PushTokenSchema.shape.token.safeParse(t).success;
