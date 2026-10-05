/**
 * F0.15 — l'écran « Changer mon email », sans écran ni réseau.
 *
 * Spec : `docs/specs/F0.15-changement-email.md` · design :
 * `docs/design/F0.15-changement-email.md`. Le pas affiché se DÉDUIT de l'état
 * du serveur (`fromServer`) : rouvrir l'écran reprend au bon pas (RE-4).
 */
import type { emailChange } from '@jp/contracts';

import { plausibleEmail, RESEND_DELAY_S } from './flow.js';
import {
  assembledCode,
  clearBox,
  emptyBoxes,
  isComplete,
  setBox,
  type Boxes,
} from './otp-boxes.js';

/** Les pas de l'écran. La frise n'en montre que trois : voir `frieze`. */
export type EmailChangeScreenStep =
  'loading' | 'load-failed' | 'start' | 'old-code' | 'new' | 'new-code' | 'done';

export interface EmailChangeFailure {
  readonly code: string;
  /** Déjà traduit par le serveur. */
  readonly message: string;
  readonly retryAfterS?: number;
}

export interface EmailChangeUiState {
  readonly step: EmailChangeScreenStep;
  /** L'adresse du compte, lue sur le SERVEUR. */
  readonly currentEmail: string | null;
  /** La saisie du pas 2 ; au pas 3, l'adresse où le code est parti. */
  readonly newEmail: string;
  readonly boxes: Boxes;
  readonly pending: boolean;
  readonly failure: EmailChangeFailure | null;
  /** Échéance du renvoi (un code par minute, F0.14), epoch ms. */
  readonly resendAllowedAt: number | null;
  /** Échéance d'un refus de débit, epoch ms. */
  readonly rateLimitedUntil: number | null;
}

export const initialEmailChangeState: EmailChangeUiState = {
  step: 'loading',
  currentEmail: null,
  newEmail: '',
  boxes: emptyBoxes(),
  pending: false,
  failure: null,
  resendAllowedAt: null,
  rateLimitedUntil: null,
};

/** RE-4 — le pas où reprendre, d'après la demande ouverte. */
export function fromServer(request: emailChange.EmailChangeRequest | null): EmailChangeScreenStep {
  if (request === null) return 'start';
  if (request.step === 'requested') return 'old-code';
  return request.newEmail === null ? 'new' : 'new-code';
}

export type EmailChangeAction =
  | { readonly type: 'load-start' }
  | { readonly type: 'loaded'; readonly state: emailChange.EmailChangeState }
  | { readonly type: 'load-failed' }
  | { readonly type: 'set-new'; readonly value: string }
  | { readonly type: 'set-box'; readonly index: number; readonly text: string }
  | { readonly type: 'clear-box'; readonly index: number }
  | { readonly type: 'send-start' }
  | { readonly type: 'sent'; readonly sent: emailChange.EmailChangeSent; readonly now: number }
  | { readonly type: 'old-verified' }
  | { readonly type: 'done'; readonly email: string }
  | { readonly type: 'failed'; readonly failure: EmailChangeFailure; readonly now: number }
  /** Design §1 — « Modifier » au pas 3 : retour au champ, rien n'est défait. */
  | { readonly type: 'edit-new' };

export function reduceEmailChange(
  state: EmailChangeUiState,
  action: EmailChangeAction,
): EmailChangeUiState {
  switch (action.type) {
    case 'load-start':
      return { ...state, step: 'loading', failure: null };
    case 'loaded':
      return {
        ...state,
        step: fromServer(action.state.request),
        currentEmail: action.state.email,
        newEmail: action.state.request?.newEmail ?? '',
        boxes: emptyBoxes(),
      };
    case 'load-failed':
      return { ...state, step: 'load-failed' };
    case 'set-new':
      return { ...state, newEmail: action.value, failure: null };
    case 'set-box':
      return { ...state, boxes: setBox(state.boxes, action.index, action.text), failure: null };
    case 'clear-box':
      return { ...state, boxes: clearBox(state.boxes, action.index) };
    case 'send-start':
      return { ...state, pending: true, failure: null };
    case 'sent':
      return {
        ...state,
        pending: false,
        step: fromServer(action.sent),
        newEmail: action.sent.newEmail ?? state.newEmail,
        boxes: emptyBoxes(),
        resendAllowedAt: action.now + RESEND_DELAY_S * 1000,
        rateLimitedUntil: null,
      };
    case 'old-verified':
      return { ...state, pending: false, step: 'new', boxes: emptyBoxes() };
    case 'done':
      return { ...state, pending: false, step: 'done', currentEmail: action.email };
    case 'failed': {
      const base = { ...state, pending: false, failure: action.failure };
      // Design §3 — la demande n'est plus là : on recommence au pas 1.
      if (action.failure.code === 'CHANGEMENT_ABSENT') {
        return { ...base, step: 'start', boxes: emptyBoxes(), newEmail: '' };
      }
      // RE-3 — adresse prise, dite seulement maintenant : retour au champ, vidé.
      if (action.failure.code === 'EMAIL_INDISPONIBLE') {
        return { ...base, step: 'new', boxes: emptyBoxes(), newEmail: '' };
      }
      if (action.failure.retryAfterS !== undefined) {
        return { ...base, rateLimitedUntil: action.now + action.failure.retryAfterS * 1000 };
      }
      return base;
    }
    case 'edit-new':
      return state.step === 'new-code'
        ? { ...state, step: 'new', boxes: emptyBoxes(), failure: null }
        : state;
  }
}

/** Design §3 — la même adresse que l'actuelle : dit tout de suite, rien n'est envoyé. */
export function isSameAddress(state: EmailChangeUiState): boolean {
  return (
    state.currentEmail !== null &&
    state.newEmail.trim().toLowerCase() === state.currentEmail.toLowerCase()
  );
}

export function isEmailChangeRateLimited(state: EmailChangeUiState, now: number): boolean {
  return state.rateLimitedUntil !== null && state.rateLimitedUntil > now;
}

/** Le bouton principal du pas en cours est-il actionnable ? */
export function canSubmitEmailChange(state: EmailChangeUiState, now: number): boolean {
  if (state.pending || isEmailChangeRateLimited(state, now)) return false;
  switch (state.step) {
    case 'start':
    case 'done':
      return true;
    case 'old-code':
    case 'new-code':
      return isComplete(state.boxes);
    case 'new':
      return plausibleEmail(state.newEmail) && !isSameAddress(state);
    default:
      return false;
  }
}

/** Le renvoi du code (pas 1 et 3) : un par minute. */
export function canResendEmailChange(state: EmailChangeUiState, now: number): boolean {
  if (state.pending || isEmailChangeRateLimited(state, now)) return false;
  if (state.step !== 'old-code' && state.step !== 'new-code') return false;
  return state.resendAllowedAt === null || state.resendAllowedAt <= now;
}

/** Le code saisi, prêt à partir. */
export const emailChangeCode = (state: EmailChangeUiState) => assembledCode(state.boxes);

/** Design §2 — la frise : le numéro (1 à 3) du pas en cours, `null` hors parcours. */
export function frieze(step: EmailChangeScreenStep): 1 | 2 | 3 | null {
  if (step === 'start' || step === 'old-code') return 1;
  if (step === 'new') return 2;
  if (step === 'new-code') return 3;
  return null;
}
