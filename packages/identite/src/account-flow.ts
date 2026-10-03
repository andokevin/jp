/**
 * Le parcours « Mon compte » — F0.11, sans écran
 *
 * **Tout ce qu'un écran décide sans dessiner est ici** : quelle pastille, quelles
 * lignes, le bouton destructif est-il actif, combien de jours restent, que faire
 * d'un 403, d'un 409, d'un 404. Pur — ni React, ni réseau, ni horloge lue en
 * douce : `now` est un paramètre. Ce qui rend chaque règle du design
 * *(docs/design/F0.11-suppression.md)* vérifiable sans téléphone.
 *
 * **Une seule machine pour quatre écrans (A à D).** Ce sont quatre vues du même
 * compte : le 202 de C doit être vu par D sans un second `GET`, la réactivation
 * du bandeau doit changer la pastille de A. Quatre états séparés auraient à se
 * resynchroniser — c'est-à-dire à diverger un jour.
 */
import { account } from '@jp/contracts';
import { date, integer } from '@jp/i18n';

import { Offline } from './api.js';
import { AccountRequestFailed } from './account-api.js';
import { ACCOUNT_LABELS } from './account-labels.js';
import type { ScreenLanguage } from './labels.js';
import { fill } from './verification-labels.js';

// ═══════════════════════════════════════════════════════════════════════════
// Les refus, classés par geste à faire
// ═══════════════════════════════════════════════════════════════════════════

export type AccountGesture = 'deactivate' | 'reactivate' | 'delete' | 'cancel';

/**
 * Six issues, une par réaction de l'écran — pas une par code d'erreur.
 * `CONFIRMATION_INVALIDE` n'a pas de case : le bouton ne s'active qu'avec un mot
 * valide, et un serveur qui le refuserait quand même tombe dans `other`, avec
 * son message traduit.
 */
export type AccountFailure =
  | { readonly kind: 'offline' }
  | { readonly kind: 'reverify' }
  | { readonly kind: 'blocked'; readonly blocages: readonly account.Blocker[] }
  | { readonly kind: 'nothing-to-cancel' }
  | { readonly kind: 'suspended' }
  | { readonly kind: 'other'; readonly message: string };

export function failureOf(error: unknown): AccountFailure {
  if (error instanceof Offline) return { kind: 'offline' };
  if (!(error instanceof AccountRequestFailed)) return { kind: 'other', message: '' };
  const code = error.body?.code;
  if (error.status === 403 && code === 'REVERIFICATION_REQUISE') return { kind: 'reverify' };
  if (error.status === 403 && code === 'COMPTE_SUSPENDU') return { kind: 'suspended' };
  if (error.status === 404 && code === 'SUPPRESSION_ABSENTE') return { kind: 'nothing-to-cancel' };
  if (error.status === 409) {
    // Le 409 porte les blocages *(contrat `DeletionBlockedSchema`)* : l'écran
    // se redessine sans refaire de `GET`. Un corps illisible retombe en `other`
    // plutôt que d'afficher un écran bloqué sans dire par quoi.
    const lu = account.DeletionBlockedSchema.safeParse(error.body);
    if (lu.success) return { kind: 'blocked', blocages: lu.data.blocages };
  }
  return { kind: 'other', message: error.body?.message ?? '' };
}

// ═══════════════════════════════════════════════════════════════════════════
// L'état et ses transitions
// ═══════════════════════════════════════════════════════════════════════════

/** Ce qu'une région vivante doit annoncer, une fois. */
export type AccountNotice =
  'reactivated' | 'cancelled' | 'blocked-now' | 'nothing-to-cancel' | 'reverify-abandoned';

export interface AccountState {
  /** Le dernier état reçu. Gardé hors ligne : c'est « le dernier état connu » du design. */
  readonly account: account.AccountStatusResponse | null;
  readonly loading: boolean;
  /** Le chargement a échoué ET on n'a rien à montrer. */
  readonly loadFailed: boolean;
  readonly offline: boolean;
  /** Le geste en vol. Un seul à la fois : les boutons se désactivent tous. */
  readonly pending: AccountGesture | null;
  /** Le dernier envoi refusé, pour le message sous le bon bouton. */
  readonly failure: { readonly gesture: AccountGesture; readonly failure: AccountFailure } | null;
  readonly notice: AccountNotice | null;
  /** La saisie de C. Vit ici pour survivre à la modale de preuve (403). */
  readonly confirmation: string;
  /** Sortie du champ au moins une fois : l'aide devient « ce n'est pas le mot ». */
  readonly confirmationTouched: boolean;
  /** La modale de preuve d'identité est ouverte. */
  readonly proofRequested: boolean;
}

export const initialAccountState: AccountState = {
  account: null,
  loading: true,
  loadFailed: false,
  offline: false,
  pending: null,
  failure: null,
  notice: null,
  confirmation: '',
  confirmationTouched: false,
  proofRequested: false,
};

export type AccountEvent =
  | { readonly type: 'load-start' }
  | { readonly type: 'load-ok'; readonly account: account.AccountStatusResponse }
  | { readonly type: 'load-failed'; readonly failure: AccountFailure }
  /** Une lecture revenue après un geste : périmée, jetée. */
  | { readonly type: 'load-dropped' }
  | { readonly type: 'offline' }
  | { readonly type: 'online' }
  | { readonly type: 'type'; readonly value: string }
  | { readonly type: 'blur' }
  | { readonly type: 'send'; readonly gesture: AccountGesture }
  | {
      readonly type: 'sent';
      readonly gesture: AccountGesture;
      readonly account: account.AccountStatusResponse;
    }
  | {
      readonly type: 'send-failed';
      readonly gesture: AccountGesture;
      readonly failure: AccountFailure;
    }
  | { readonly type: 'proof-ok' }
  | { readonly type: 'proof-abandoned' }
  | { readonly type: 'notice-read' };

const ANNONCE_DU_SUCCES: Readonly<Partial<Record<AccountGesture, AccountNotice>>> = {
  reactivate: 'reactivated',
  cancel: 'cancelled',
};

export function reduceAccount(state: AccountState, event: AccountEvent): AccountState {
  switch (event.type) {
    case 'load-start':
      return { ...state, loading: true };
    case 'load-ok':
      // Une réponse reçue prouve le réseau : l'état hors ligne tombe avec elle.
      return {
        ...state,
        account: event.account,
        loading: false,
        loadFailed: false,
        offline: false,
      };
    case 'load-dropped':
      return { ...state, loading: false };
    case 'load-failed':
      // **Un `fetch` rejeté ne prouve PAS la coupure** : API injoignable,
      // portail Wi-Fi, délai dépassé. Seul l'abonnement au réseau pose
      // `offline` — sinon rien ne le lèverait, puisque le réseau n'a pas
      // changé, et tous les boutons resteraient éteints.
      return {
        ...state,
        loading: false,
        // Un rechargement raté ne vide pas l'écran : il garde ce qu'il sait.
        loadFailed: state.account === null,
      };
    case 'offline':
      return { ...state, offline: true };
    case 'online':
      return { ...state, offline: false };
    case 'type':
      // Une frappe efface le refus d'envoi : il parlait de la saisie d'avant.
      return {
        ...state,
        confirmation: event.value,
        failure: state.failure?.gesture === 'delete' ? null : state.failure,
      };
    case 'blur':
      return { ...state, confirmationTouched: true };
    case 'send':
      // Un geste à la fois. Le second appui, pendant le premier, n'existe pas.
      if (state.pending !== null) return state;
      return { ...state, pending: event.gesture, failure: null, notice: null };
    case 'sent':
      return {
        ...state,
        account: event.account,
        pending: null,
        offline: false,
        failure: null,
        notice: ANNONCE_DU_SUCCES[event.gesture] ?? null,
        ...(event.gesture === 'delete' ? { confirmation: '', confirmationTouched: false } : {}),
      };
    case 'send-failed':
      return failed(state, event.gesture, event.failure);
    case 'proof-ok':
      return { ...state, proofRequested: false };
    case 'proof-abandoned':
      // Retour à C, champ INTACT *(design §1)* : retaper le mot serait une punition.
      return { ...state, proofRequested: false, notice: 'reverify-abandoned' };
    case 'notice-read':
      return { ...state, notice: null };
  }
}

function failed(state: AccountState, gesture: AccountGesture, f: AccountFailure): AccountState {
  const base = { ...state, pending: null };
  switch (f.kind) {
    case 'offline':
      // Même règle qu'au chargement : c'est l'abonnement au réseau qui dit
      // « hors ligne », pas un envoi raté. Le refus est gardé, le bouton se
      // rallume, la personne peut réessayer.
      return { ...base, failure: { gesture, failure: f } };
    case 'reverify':
      // Pas un échec : une étape. Le hook rejouera la même requête après la preuve.
      return { ...base, proofRequested: true };
    case 'blocked':
      // Une commande est née entre l'ouverture de C et l'appui. L'écran bascule
      // dans le cas bloqué avec les blocages REÇUS, et le champ est vidé : il
      // ne sera même plus monté (D-6), le garder rempli ferait un mot fantôme.
      return {
        ...base,
        account: base.account ? { ...base.account, blocages: [...f.blocages] } : base.account,
        confirmation: '',
        confirmationTouched: false,
        notice: 'blocked-now',
      };
    case 'nothing-to-cancel':
      return { ...base, notice: 'nothing-to-cancel' };
    case 'suspended':
      return {
        ...base,
        account: base.account ? { ...base.account, statut: 'suspended' } : base.account,
        failure: { gesture, failure: f },
      };
    case 'other':
      return { ...base, failure: { gesture, failure: f } };
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// Ce que les écrans lisent
// ═══════════════════════════════════════════════════════════════════════════

/**
 * La situation du compte, telle que l'écran la raconte.
 *
 * **« Programmée » l'emporte sur « suspendu »** : un compte suspendu peut encore
 * annuler sa suppression — il reste suspendu *(spec §4, « une sanction survit à
 * la demande »)*. Montrer « Suspendu » seul lui cacherait l'échéance et le seul
 * geste qu'il lui reste.
 */
export type AccountPhase = 'active' | 'deactivated' | 'scheduled' | 'suspended';

export function phaseOf(a: account.AccountStatusResponse): AccountPhase {
  if (a.suppressionPrevueLe !== null) return 'scheduled';
  return a.statut;
}

/** Les éléments de l'écran A. Un booléen par élément, pour que le rendu n'ait aucun `if` métier. */
export interface AccountHomeView {
  readonly phase: AccountPhase;
  readonly tone: 'success' | 'neutral' | 'danger';
  readonly showDeactivate: boolean;
  readonly showDelete: boolean;
  readonly showScheduledRow: boolean;
  readonly showReactivate: boolean;
}

export function homeViewOf(a: account.AccountStatusResponse): AccountHomeView {
  const phase = phaseOf(a);
  return {
    phase,
    tone: phase === 'active' ? 'success' : phase === 'scheduled' ? 'danger' : 'neutral',
    showDeactivate: phase === 'active',
    showDelete: phase === 'active' || phase === 'deactivated',
    showScheduledRow: phase === 'scheduled',
    showReactivate: phase === 'deactivated',
  };
}

/** Le bandeau global : quelle variante, ou aucune. */
export type AccountBanner = 'deactivated' | 'deletion' | 'suspended' | null;

export function bannerOf(a: account.AccountStatusResponse | null): AccountBanner {
  if (a === null) return null;
  const phase = phaseOf(a);
  if (phase === 'scheduled') return 'deletion';
  if (phase === 'active') return null;
  return phase;
}

/**
 * Le nombre de jours affiché sur D *(design §3 D)*.
 *
 * `ceil` et non `floor` : à 29 jours et une heure, il reste « 30 jours » de
 * compte — dire 29 avancerait l'échéance. Borné à `[0, 30]` parce que
 * l'horloge d'un téléphone dérive : une date du serveur lue avec une horloge
 * en retard de deux mois ne doit pas afficher « Dans 90 jours ». La date, elle,
 * vient du serveur et reste vraie ; elle est toujours affichée à côté.
 */
export function daysLeft(suppressionPrevueLe: string, now: number): number {
  const reste = Date.parse(suppressionPrevueLe) - now;
  if (!Number.isFinite(reste)) return 0;
  return Math.min(account.DELETION_DELAY_DAYS, Math.max(0, Math.ceil(reste / 86_400_000)));
}

export function countdownLabel(language: ScreenLanguage, jours: number): string {
  const t = ACCOUNT_LABELS[language];
  if (jours === 0) return t.accountScheduledCountdownZero;
  if (jours === 1) return t.accountScheduledCountdownOne;
  return fill(t.accountScheduledCountdownOther, { jours: integer(jours, language) });
}

/** La date d'échéance en mots, fuseau d'Antananarivo. */
export function deletionDate(language: ScreenLanguage, suppressionPrevueLe: string): string {
  return date(new Date(suppressionPrevueLe), language);
}

/** Une ligne de la carte de conséquences. `amount` : le montant à écrire en gras. */
export interface ConsequenceLine {
  readonly key: 'cagnotte' | 'orders' | 'reviews' | 'shop' | 'profile';
  readonly text: string;
  readonly amount?: string;
}

/**
 * Les lignes applicables, dans l'ordre du design — **profil toujours**.
 *
 * La carte n'est jamais vide : un compte sans cagnotte, sans commande ni
 * boutique perd quand même son profil, et une carte « Ce que vous perdrez »
 * sans ligne dirait qu'on ne perd rien.
 *
 * `formatAmount` est injecté : ce paquet ne dépend pas de `@jp/money`, et c'est
 * `@jp/money` seul qui sait écrire des Ariary (« 4 500 Ar », espace fine).
 */
export function consequenceLines(
  language: ScreenLanguage,
  c: account.AccountStatusResponse['consequences'],
  formatAmount: (ariary: number) => string,
): ConsequenceLine[] {
  const t = ACCOUNT_LABELS[language];
  const lignes: ConsequenceLine[] = [];
  if (c.cagnotte > 0) {
    const montant = formatAmount(c.cagnotte);
    lignes.push({
      key: 'cagnotte',
      text: fill(t.accountConsequenceCagnotte, { montant }),
      amount: montant,
    });
  }
  if (c.commandesPassees > 0) {
    lignes.push({
      key: 'orders',
      text:
        c.commandesPassees === 1
          ? t.accountConsequenceOrdersOne
          : fill(t.accountConsequenceOrdersOther, {
              nombre: integer(c.commandesPassees, language),
            }),
    });
  }
  if (c.avis > 0) lignes.push({ key: 'reviews', text: t.accountConsequenceReviews });
  if (c.boutique) lignes.push({ key: 'shop', text: t.accountConsequenceShop });
  lignes.push({ key: 'profile', text: t.accountConsequenceProfile });
  return lignes;
}

/** Où mène le lien d'une carte bloquante. */
export type BlockerTarget =
  | { readonly to: 'order'; readonly orderId: string }
  | { readonly to: 'orders' }
  | { readonly to: 'studio' };

export interface BlockerCard {
  readonly code: account.BlockerCode;
  readonly title: string;
  readonly body: string;
  readonly action: string;
  readonly target: BlockerTarget;
}

export function blockerCards(
  language: ScreenLanguage,
  blocages: readonly account.Blocker[],
): BlockerCard[] {
  const t = ACCOUNT_LABELS[language];
  return blocages.map((b) => {
    const nombre = integer(b.nombre, language);
    if (b.code === 'COMMANDE_EN_COURS_ACHAT') {
      const une = b.nombre === 1;
      return {
        code: b.code,
        title: une
          ? t.accountBlockerBuyerTitleOne
          : fill(t.accountBlockerBuyerTitleOther, { nombre }),
        body: t.accountBlockerBuyerBody,
        // La commande précise seulement si le serveur l'a nommée : il ne le
        // fait que pour une seule commande d'achat *(contrat `BlockerSchema`)*.
        action:
          une && b.commandeId ? t.accountBlockerBuyerActionOne : t.accountBlockerBuyerActionOther,
        target: une && b.commandeId ? { to: 'order', orderId: b.commandeId } : { to: 'orders' },
      };
    }
    return {
      code: b.code,
      title:
        b.nombre === 1
          ? t.accountBlockerSellerTitleOne
          : fill(t.accountBlockerSellerTitleOther, { nombre }),
      body: t.accountBlockerSellerBody,
      action: t.accountBlockerSellerAction,
      target: { to: 'studio' },
    };
  });
}

/** Le mot affiché dans le libellé du champ — celui de la langue de l'écran. */
export function confirmationPrompt(language: ScreenLanguage): string {
  const t = ACCOUNT_LABELS[language];
  return fill(t.accountConfirmLabel, { mot: t.accountConfirmWord });
}

/**
 * Le bouton « Supprimer définitivement » est-il actif ?
 *
 * Quatre conditions, toutes nécessaires : un état connu, **aucun blocage**
 * (sinon le bouton n'est même pas monté — D-6), le mot exact selon la règle
 * PARTAGÉE avec le serveur (`account.confirmationValide`), du réseau, et rien
 * en vol. Hors ligne, un mot exact ne suffit pas : les conséquences en cache
 * peuvent dater, et l'envoi ne partirait pas.
 */
export function canSubmitDeletion(state: AccountState): boolean {
  return (
    state.account !== null &&
    state.account.blocages.length === 0 &&
    account.confirmationValide(state.confirmation) &&
    !state.offline &&
    state.pending === null
  );
}

/** « Ce n'est pas le mot attendu » : après sortie du champ, avec une valeur fausse et non vide. */
export function showMismatch(state: AccountState): boolean {
  return (
    state.confirmationTouched &&
    state.confirmation.trim() !== '' &&
    !account.confirmationValide(state.confirmation)
  );
}

/**
 * Le mot vient-il de DEVENIR exact ? Pour l'annonce au lecteur d'écran, faite
 * **une fois** à la transition — pas à chaque frappe ensuite *(design §6)*.
 */
export function becameValid(before: string, after: string): boolean {
  return !account.confirmationValide(before) && account.confirmationValide(after);
}

/** Le texte d'une annonce, dans la langue de l'écran. */
export function noticeText(language: ScreenLanguage, notice: AccountNotice): string {
  const t = ACCOUNT_LABELS[language];
  switch (notice) {
    case 'reactivated':
      return t.accountReactivateDone;
    case 'cancelled':
      return t.accountCancelDone;
    case 'blocked-now':
      return t.accountErrorBlockedNow;
    case 'nothing-to-cancel':
      return t.accountErrorNothingToCancel;
    case 'reverify-abandoned':
      return t.accountErrorReverifyAbandoned;
  }
}

/**
 * Le message sous le bouton d'un geste — ou `null`.
 *
 * **Hors ligne d'abord** : le bouton est désactivé et la phrase dit pourquoi
 * *(design, état « hors ligne » de chaque écran)*, quel que soit le dernier
 * refus.
 *
 * Le message du serveur est préféré quand il existe : il est déjà traduit, dans
 * la langue annoncée. Le texte générique « L'envoi n'a pas abouti » ne sert
 * qu'à une panne sans corps lisible.
 */
export function failureText(
  language: ScreenLanguage,
  state: AccountState,
  gesture: AccountGesture,
): string | null {
  const t = ACCOUNT_LABELS[language];
  if (state.offline) return t.accountErrorOfflineAction;
  if (state.failure?.gesture !== gesture) return null;
  const f = state.failure.failure;
  switch (f.kind) {
    case 'suspended':
      return t.accountErrorReactivateSuspended;
    case 'offline':
      return t.accountErrorSendFailed;
    case 'other':
      return f.message !== '' ? f.message : t.accountErrorSendFailed;
    default:
      return null;
  }
}
