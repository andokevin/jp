/**
 * F0.16 — le champ téléphone, sans écran ni réseau.
 *
 * Spec : `docs/specs/F0.16-telephone.md` · design : `docs/design/F0.16-telephone.md`.
 *
 * **Aucun état de ce module ne dit « bloquant »** (R-C16) : il n'existe pas de
 * `canPay`. Le parent (la commande, F3.3) n'a pas de quoi désactiver un
 * paiement avec lui.
 */
import { phone as contrat } from '@jp/contracts';

import {
  assembledCode,
  clearBox,
  emptyBoxes,
  isComplete,
  setBox,
  type Boxes,
} from './otp-boxes.js';

/**
 * Design §1 — le masque à la frappe, groupes 3-2-3-2 : `0341234567` →
 * `034 12 345 67`. Ne garde que les chiffres, au plus dix ; une saisie
 * internationale (`+261…`) est d'abord ramenée au format national.
 */
export function formatPhone(saisie: string): string {
  const normalise = contrat.normaliserTelephone(saisie);
  const brut = saisie.replace(/\D/g, '');
  // Une forme internationale en cours de frappe (+261…, 00261…, 261…) :
  // gardée telle quelle, sans tronquer, jusqu'à ce qu'elle soit lisible
  // (revue — tronquer à dix chiffres la rendait impossible à finir).
  if (normalise === null && /^(\+|00|261)/.test(saisie.trim())) {
    return (saisie.trim().startsWith('+') ? '+' : '') + brut.slice(0, 15);
  }
  // Une saisie qui commence par le 3 (sans le 0) : le 0 est posé tout de suite,
  // le groupement ne saute pas au dixième chiffre.
  const chiffres = (normalise ?? (brut.startsWith('3') ? `0${brut}` : brut)).slice(0, 10);
  const groupes = [
    chiffres.slice(0, 3),
    chiffres.slice(3, 5),
    chiffres.slice(5, 8),
    chiffres.slice(8, 10),
  ];
  return groupes.filter((g) => g.length > 0).join(' ');
}

export type PhoneStep = 'loading' | 'idle' | 'code-sent' | 'verified' | 'skipped';

export interface PhoneFailure {
  readonly code: string;
  readonly message: string;
  readonly retryAfterS?: number;
}

export interface PhoneUiState {
  readonly step: PhoneStep;
  /** La saisie, masquée. */
  readonly input: string;
  /** Le numéro enregistré côté serveur, normalisé. */
  readonly saved: string | null;
  readonly boxes: Boxes;
  readonly pending: boolean;
  readonly failure: PhoneFailure | null;
  /** Epoch ms de l'envoi du dernier code : le lien « continuer » en dépend. */
  readonly sentAt: number | null;
  readonly skipAfterS: number;
  readonly rateLimitedUntil: number | null;
}

export const initialPhoneState: PhoneUiState = {
  step: 'loading',
  input: '',
  saved: null,
  boxes: emptyBoxes(),
  pending: false,
  failure: null,
  sentAt: null,
  skipAfterS: contrat.PHONE_SKIP_AFTER_S,
  rateLimitedUntil: null,
};

export type PhoneAction =
  | { readonly type: 'loaded'; readonly state: contrat.PhoneState }
  | { readonly type: 'load-failed' }
  | { readonly type: 'set-input'; readonly value: string }
  | { readonly type: 'set-box'; readonly index: number; readonly text: string }
  | { readonly type: 'clear-box'; readonly index: number }
  | { readonly type: 'send-start' }
  | { readonly type: 'sent'; readonly sent: contrat.PhoneSent; readonly now: number }
  | { readonly type: 'verified'; readonly state: contrat.PhoneState }
  | { readonly type: 'failed'; readonly failure: PhoneFailure; readonly now: number }
  /** RT-3 — « Continuer sans vérifier ». */
  | { readonly type: 'skip' };

export function reducePhone(state: PhoneUiState, action: PhoneAction): PhoneUiState {
  switch (action.type) {
    case 'loaded':
      return {
        ...state,
        step: action.state.verified ? 'verified' : 'idle',
        saved: action.state.phone,
        input: action.state.phone ? formatPhone(action.state.phone) : '',
      };
    case 'load-failed':
      return { ...state, step: 'idle' };
    case 'set-input': {
      const input = formatPhone(action.value);
      // RT-5 — modifier le numéro revient à « non vérifié », côté écran aussi.
      const change = contrat.normaliserTelephone(input) !== state.saved;
      return {
        ...state,
        input,
        failure: null,
        step: change && state.step !== 'loading' ? 'idle' : state.step,
        boxes: change ? emptyBoxes() : state.boxes,
        // Revue — le décompte valait pour l'ancien numéro.
        sentAt: change ? null : state.sentAt,
      };
    }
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
        saved: action.sent.phone,
        skipAfterS: action.sent.skipAfterS,
        boxes: emptyBoxes(),
        rateLimitedUntil: null,
        ...(action.sent.verified
          ? { step: 'verified' as const, sentAt: null }
          : action.sent.expiresInS === null
            ? // Enregistré sans SMS (débit du numéro, revue R-C16) : comme
              // un SMS qui n'a pas pu partir.
              {
                step: 'idle' as const,
                sentAt: null,
                failure: { code: 'SMS_INDISPONIBLE', message: '' },
              }
            : { step: 'code-sent' as const, sentAt: action.now }),
      };
    case 'verified':
      return { ...state, pending: false, step: 'verified', saved: action.state.phone };
    case 'failed': {
      // R-C16 (revue) — le SMS n'est pas parti, mais le serveur a GARDÉ le
      // numéro : l'écran le sait aussi, et « continuer » devient possible.
      const garde =
        action.failure.code === 'SMS_INDISPONIBLE'
          ? { saved: contrat.normaliserTelephone(state.input) ?? state.saved }
          : {};
      const base = { ...state, ...garde, pending: false, failure: action.failure };
      if (action.failure.retryAfterS !== undefined) {
        return { ...base, rateLimitedUntil: action.now + action.failure.retryAfterS * 1000 };
      }
      return base;
    }
    case 'skip':
      return { ...state, step: 'skipped', failure: null };
  }
}

/** « Vérifier » : un numéro lisible, pas déjà vérifié, rien en vol, pas de refus de débit. */
export function canSendPhone(state: PhoneUiState, now: number): boolean {
  if (state.pending) return false;
  if (state.rateLimitedUntil !== null && state.rateLimitedUntil > now) return false;
  if (contrat.normaliserTelephone(state.input) === null) return false;
  return state.step === 'idle' || state.step === 'skipped' || state.step === 'code-sent';
}

export function canVerifyPhone(state: PhoneUiState): boolean {
  return state.step === 'code-sent' && !state.pending && isComplete(state.boxes);
}

/**
 * RT-3 — « Continuer sans vérifier » : 60 s après l'envoi, ou tout de suite
 * si le SMS n'a pas pu partir (R-C16 : l'attendre n'aurait pas de sens).
 */
export function canSkipPhone(state: PhoneUiState, now: number): boolean {
  if (state.saved === null || state.step === 'verified' || state.step === 'skipped') return false;
  // Continuer vaut pour le numéro ENREGISTRÉ : il doit être celui affiché.
  if (contrat.normaliserTelephone(state.input) !== state.saved) return false;
  if (state.failure?.code === 'SMS_INDISPONIBLE') return true;
  return state.sentAt !== null && now >= state.sentAt + state.skipAfterS * 1000;
}

/** Le décompte avant « Continuer sans vérifier », en secondes ; `null` s'il ne court pas. */
export function skipCountdownS(state: PhoneUiState, now: number): number | null {
  if (state.step !== 'code-sent' || state.sentAt === null) return null;
  const reste = Math.ceil((state.sentAt + state.skipAfterS * 1000 - now) / 1000);
  return reste > 0 ? reste : null;
}

export const phoneCode = (state: PhoneUiState) => assembledCode(state.boxes);
