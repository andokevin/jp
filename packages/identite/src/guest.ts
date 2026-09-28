/**
 * F0.10 — la consultation en invité, côté client : ce qui se décide sans écran
 *
 * Spec : `docs/specs/F0.10-invite.md` RI-2, RI-6, RI-7. Tout est pur ici, sauf
 * `GuestClient` : l'application range, relit et navigue ; ces fonctions
 * disent QUOI ranger et OÙ aller.
 */
import { guest, type auth } from '@jp/contracts';

import { createCaller, type ClientOptions } from './http.js';

/**
 * RI-7 — une intention vaut 30 minutes : la réservation la plus longue
 * (catalogue, R-H3). Plus vieille, la réservation qu'elle suppose a expiré.
 */
export const GUEST_INTENT_TTL_MS = 30 * 60_000;

/**
 * Un jeton invité n'est RÉUTILISÉ pour un nouveau « Je prends » que s'il lui
 * reste au moins la durée d'une réservation. Sinon il pourrait expirer au
 * milieu de l'inscription, et le rattachement rendrait 0 pour une
 * réservation encore vivante.
 */
export const GUEST_TOKEN_MIN_REMAINING_MS = GUEST_INTENT_TTL_MS;

/** Le jeton tel que l'appareil le range : le secret et son échéance. */
export interface StoredGuest {
  readonly token: string;
  readonly expiresAt: number;
}

/**
 * RI-7 — ce qu'il faut pour revenir EXACTEMENT où l'on était : l'écran,
 * l'article, la taille (la variante), la quantité.
 */
export interface GuestIntent {
  /** Le chemin expo-router de l'écran d'origine, ex. `/article/abc`. */
  readonly path: string;
  readonly articleId: string;
  /** `null` pour un article sans variante choisie (taille unique). */
  readonly variantId: string | null;
  readonly quantity: number;
  readonly createdAt: number;
}

/** Où aller après l'inscription, dans la forme que `router.push` accepte. */
export interface ResumeTarget {
  readonly pathname: string;
  readonly params: {
    readonly article: string;
    readonly quantite: string;
    readonly variante?: string;
  };
}

/** Le jeton rangé, s'il peut encore servir à un « Je prends » (sinon en créer un). */
export function usableGuestToken(stored: StoredGuest | null, now: number): string | null {
  if (stored === null) return null;
  return stored.expiresAt - now >= GUEST_TOKEN_MIN_REMAINING_MS ? stored.token : null;
}

/**
 * Le jeton à joindre à la vérification du code : tout jeton non expiré. Plus
 * large que `usableGuestToken` — une réservation posée il y a 20 minutes avec
 * un jeton qui expire dans 10 doit quand même être reprise.
 */
export function guestTokenToAttach(stored: StoredGuest | null, now: number): string | null {
  if (stored === null) return null;
  return stored.expiresAt > now ? stored.token : null;
}

/**
 * Après une session ouverte, le jeton envoyé est consommé — qu'il ait rattaché
 * quelque chose ou non (RI-6). `guestReservationsAttached` présent = le
 * serveur l'a reçu ; on l'oublie alors. Absent = on ne l'avait pas envoyé.
 */
export function shouldForgetGuestToken(session: auth.SessionResponse): boolean {
  return session.guestReservationsAttached !== undefined;
}

/**
 * Fabrique une intention valide, ou `null` si les valeurs ne décrivent pas un
 * retour possible : chemin qui ne commence pas par `/`, quantité non entière
 * ou nulle. Une intention fausse ferait revenir sur un écran cassé.
 */
export function makeGuestIntent(
  input: Omit<GuestIntent, 'createdAt'>,
  now: number,
): GuestIntent | null {
  if (!input.path.startsWith('/') || input.articleId.length === 0) return null;
  if (!Number.isInteger(input.quantity) || input.quantity < 1) return null;
  return { ...input, createdAt: now };
}

/**
 * RI-7 — la cible de reprise, ou `null` : pas d'intention, trop vieille, ou
 * **aucune réservation reprise** par le compte. Ce dernier cas compte : la
 * réservation a expiré pendant l'inscription, ou le rattachement a échoué
 * (RI-5) ; ramener sur la fiche comme si l'article était réservé est ce que
 * RI-7 dit pire que l'accueil.
 */
export function resumeTarget(
  intent: GuestIntent | null,
  now: number,
  reservationsAttached: number | undefined,
): ResumeTarget | null {
  if (intent === null || reservationsAttached === undefined || reservationsAttached < 1) {
    return null;
  }
  const age = now - intent.createdAt;
  if (age < 0 || age > GUEST_INTENT_TTL_MS) return null;
  return {
    pathname: intent.path,
    params: {
      article: intent.articleId,
      quantite: String(intent.quantity),
      ...(intent.variantId !== null ? { variante: intent.variantId } : {}),
    },
  };
}

/**
 * Relit ce que l'appareil a rangé. Tout ce qui n'a pas la forme attendue —
 * JSON cassé, champ manquant, valeur d'une version antérieure — rend `null`
 * plutôt que de lever : une préférence locale illisible ne doit jamais
 * empêcher l'application de démarrer.
 */
export function parseStoredGuest(raw: string | null): StoredGuest | null {
  const o = parseObject(raw);
  if (o === null) return null;
  const { token, expiresAt } = o;
  if (typeof token !== 'string' || !guest.guestToken.safeParse(token).success) return null;
  if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt)) return null;
  return { token, expiresAt };
}

export function parseGuestIntent(raw: string | null): GuestIntent | null {
  const o = parseObject(raw);
  if (o === null) return null;
  const { path, articleId, variantId, quantity, createdAt } = o;
  if (typeof path !== 'string' || typeof articleId !== 'string') return null;
  if (variantId !== null && typeof variantId !== 'string') return null;
  if (typeof quantity !== 'number' || typeof createdAt !== 'number') return null;
  const intent = makeGuestIntent({ path, articleId, variantId, quantity }, createdAt);
  return intent;
}

function parseObject(raw: string | null): Record<string, unknown> | null {
  if (raw === null) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return v !== null && typeof v === 'object' && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** `POST /invites` — sans jeton de compte : c'est ce qu'on demande quand on n'en a pas. */
export class GuestClient {
  private readonly call: ReturnType<typeof createCaller>;

  constructor(options: Omit<ClientOptions, 'token'>) {
    this.call = createCaller(options);
  }

  async create(): Promise<StoredGuest> {
    const r = guest.GuestSessionResponseSchema.parse(await this.call('POST', guest.PATHS.invites));
    return { token: r.guestToken, expiresAt: r.expiresAt };
  }
}
