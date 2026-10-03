/**
 * La machine à états de la preuve d'identité — F0.2, R-C17 / décision D10
 *
 * **Une session ouverte prouve qu'on s'est authentifié un jour.** Elle ne
 * prouve pas que la personne devant l'écran est toujours la propriétaire du
 * compte : un téléphone déverrouillé posé sur une table suffit à défaire cette
 * hypothèse. Avant de couper un appareil, on redemande une preuve.
 *
 * **Deux chemins, et le second n'est pas le cas dégradé.**
 * `mot_de_passe_empreinte` est nullable à dessein *(F0.1)* : un compte ouvert
 * par code ou par Google n'en a jamais choisi, et c'est probablement la
 * majorité. L'écran propose donc le mot de passe **s'il en existe un**, et le
 * code dans tous les cas.
 *
 * Réducteur pur : aucun appel réseau, aucun React. Les effets vivent dans le
 * hook — c'est ce qui rend ces transitions vérifiables sans navigateur.
 */
import { emptyBoxes, clearBox, isComplete, setBox, type Boxes } from './otp-boxes.js';
import { RESEND_DELAY_S, type Failure } from './flow.js';

/**
 * Deux étapes, et une fin.
 *
 * `done` n'est pas décoratif : c'est lui qui interdit de re-soumettre une
 * preuve déjà acceptée pendant que l'écran appelant se referme.
 */
export type ReverifyStep = 'password' | 'code' | 'done';

export interface ReverifyState {
  readonly step: ReverifyStep;
  readonly password: string;
  readonly boxes: Boxes;
  readonly pending: boolean;
  readonly offline: boolean;
  readonly failure: Failure | null;
  /** Échéance du code, en epoch ms. Vient du serveur, jamais d'un décompte local. */
  readonly expiresAt: number | null;
  readonly resendAllowedAt: number | null;
  /** Fin de la fenêtre de confiance, rendue par le serveur *(`confianceJusquA`)*. */
  readonly trustedUntil: number | null;
}

/**
 * L'étape de départ dépend du compte, pas d'une transition.
 *
 * `hasPassword` est donc un PARAMÈTRE de l'état initial et non un champ de
 * l'état : il ne change jamais pendant la vie de l'écran, et le ranger dans
 * l'état inviterait à le faire changer.
 */
export function initialReverifyState(hasPassword: boolean): ReverifyState {
  return {
    step: hasPassword ? 'password' : 'code',
    password: '',
    boxes: emptyBoxes(),
    pending: false,
    offline: false,
    failure: null,
    expiresAt: null,
    resendAllowedAt: null,
    trustedUntil: null,
  };
}

export type ReverifyAction =
  | { readonly type: 'setPassword'; readonly value: string }
  | { readonly type: 'setCodeBox'; readonly index: number; readonly text: string }
  | { readonly type: 'clearCodeBox'; readonly index: number }
  | { readonly type: 'switchToCode' }
  | { readonly type: 'submitStarted' }
  | { readonly type: 'codeRequested'; readonly expiresInS: number; readonly now: number }
  | { readonly type: 'confirmed'; readonly trustedUntil: number }
  | { readonly type: 'failed'; readonly failure: Failure }
  | { readonly type: 'wentOffline' }
  | { readonly type: 'cameOnline' };

export function reduceReverify(state: ReverifyState, action: ReverifyAction): ReverifyState {
  switch (action.type) {
    case 'setPassword':
      // Toute frappe efface l'erreur : elle portait sur la valeur précédente,
      // et la laisser affichée accuse la nouvelle à tort.
      return { ...state, password: action.value, failure: null };

    case 'setCodeBox':
      return { ...state, boxes: setBox(state.boxes, action.index, action.text), failure: null };

    case 'clearCodeBox':
      return { ...state, boxes: clearBox(state.boxes, action.index), failure: null };

    case 'switchToCode':
      // Le mot de passe saisi est EFFACÉ en basculant : quelqu'un qui demande
      // un code vient d'admettre qu'il ne s'en souvient pas, et un champ
      // masqué laissé en place derrière l'écran est un secret qui traîne.
      return { ...state, step: 'code', password: '', failure: null };

    case 'submitStarted':
      return { ...state, pending: true, failure: null };

    case 'codeRequested':
      return {
        ...state,
        step: 'code',
        pending: false,
        failure: null,
        offline: false,
        expiresAt: action.now + action.expiresInS * 1000,
        resendAllowedAt: action.now + RESEND_DELAY_S * 1000,
        boxes: emptyBoxes(),
      };

    case 'confirmed':
      return {
        ...state,
        step: 'done',
        pending: false,
        failure: null,
        trustedUntil: action.trustedUntil,
      };

    case 'failed':
      // Les chiffres restent à l'écran : même règle qu'à la connexion
      // *(US-AUTH-02 CA4)*. Retaper six chiffres parce qu'on s'est trompé de
      // mot de passe serait une punition sans rapport.
      return { ...state, pending: false, failure: action.failure };

    case 'wentOffline':
      // Hors ligne EFFACE l'erreur : une requête qui n'est jamais partie n'est
      // pas un refus du serveur, et les deux affichés ensemble se contredisent.
      return { ...state, pending: false, offline: true, failure: null };

    case 'cameOnline':
      return { ...state, offline: false };
  }
}

/**
 * Le bouton de confirmation est-il actionnable ?
 *
 * **Hors ligne désactive toujours** : la fenêtre de confiance s'ouvre côté
 * serveur, donc envoyer pour échouer après trente secondes d'attente est pire
 * que de ne pas envoyer.
 */
export function canSubmitReverify(state: ReverifyState): boolean {
  if (state.pending || state.offline || state.step === 'done') return false;
  return state.step === 'password' ? state.password.length > 0 : isComplete(state.boxes);
}

/** Le renvoi de code n'est offert qu'une fois le délai de débit écoulé *(R-C7)*. */
export function canResendReverify(state: ReverifyState, now: number): boolean {
  if (state.pending || state.offline || state.resendAllowedAt === null) return false;
  return now >= state.resendAllowedAt;
}

/**
 * L'adresse, masquée pour l'écran de preuve : `h***a@exemple.mg`.
 *
 * **Ce n'est pas une mesure de sécurité** — la personne est authentifiée, elle
 * connaît sa propre adresse. C'est une mesure de discrétion : cet écran
 * s'ouvre souvent en public, au stand ou dans un taxi-be, et une adresse
 * complète affichée en grand se lit par-dessus l'épaule.
 *
 * Une partie locale trop courte pour être masquée ne l'est pas : inventer des
 * étoiles ferait croire à des caractères qui n'existent pas.
 */
export function maskEmail(email: string): string {
  const arobase = email.lastIndexOf('@');
  if (arobase <= 0) return email;
  const locale = email.slice(0, arobase);
  const domaine = email.slice(arobase);
  if (locale.length <= 2) return `${locale}${domaine}`;
  return `${locale[0] ?? ''}***${locale[locale.length - 1] ?? ''}${domaine}`;
}
