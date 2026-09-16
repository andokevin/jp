/**
 * La machine à états du dépôt de vérification — F0.6
 *
 * **Deux choses vivent ici, et elles n'ont pas le même rythme.** Le formulaire
 * de dépôt, qui change à chaque frappe ; et la *vue* du dossier, qui ne dépend
 * que de ce que le serveur a répondu et de l'heure qu'il est. Les deux sont
 * pures : aucun appel réseau, aucun React, aucun rendu — donc vérifiables sans
 * téléphone ni navigateur.
 *
 * **La règle que ce fichier fait tenir** : il y a *quatre* statuts de dossier
 * et *six* vues d'écran. L'écart est voulu. « En cours depuis 30 secondes » et
 * « en cours depuis six heures » sont le même statut — la boutique n'a rien de
 * plus à faire dans un cas comme dans l'autre *(décision D8)* — mais un écran
 * qui afficherait la même phrase pendant six heures mentirait. La nuance est
 * calculée ici, elle n'existe ni en base ni dans le contrat.
 */
import { verification } from '@jp/contracts';

/** Ce que l'écran de statut doit montrer. */
export type VerificationView =
  | 'depot' // aucun dossier : le formulaire
  | 'attente' // en cours, et c'est normal
  | 'attente-longue' // en cours, mais au-delà du délai habituel
  | 'reprise' // parcours interrompu : « Reprendre »
  | 'refus' // refusé, avec un motif
  | 'verifiee';

/**
 * Au-delà de cinq minutes, l'écran change de phrase.
 *
 * Le cas nominal se règle en moins d'une minute ; cinq laisse de la marge à un
 * réseau lent avant qu'on ne parle de « contrôle supplémentaire ». La valeur
 * est ici et nulle part ailleurs — dans un écran, elle aurait un jumeau.
 */
export const LONG_WAIT_MS = 5 * 60 * 1000;

/**
 * Quelle vue, pour quel état ?
 *
 * `null` veut dire « on n'a encore rien reçu du serveur » — pas « aucun
 * dossier ». La distinction appartient à l'appelant : c'est l'état de
 * chargement, et il se raconte autrement que le formulaire vide.
 */
export function viewOf(
  status: verification.StatusResponse | null,
  now: number,
): VerificationView | null {
  if (status === null) return null;

  switch (status.statut) {
    case 'absente':
      return 'depot';
    case 'verifiee':
      return 'verifiee';
    case 'refusee':
      return 'refus';
    case 'en_cours': {
      // La reprise l'emporte sur l'attente : quelqu'un qui a fermé la fenêtre
      // du prestataire attendrait sinon un verdict qui ne viendra jamais.
      if (status.reprisePossible) return 'reprise';
      const depuis = status.deposeLe === null ? 0 : now - Date.parse(status.deposeLe);
      // `Number.isFinite` : une date illisible ne doit pas produire un NaN qui
      // comparerait faux dans les deux sens et figerait l'écran sur « attente ».
      if (!Number.isFinite(depuis)) return 'attente';
      return depuis >= LONG_WAIT_MS ? 'attente-longue' : 'attente';
    }
  }
}

/** Le dossier peut-il repartir pour une tentative ? */
export function canRetry(status: verification.StatusResponse | null): boolean {
  if (status === null) return false;
  if (status.refusDefinitif) return false;
  if (status.statut === 'verifiee') return false;
  return status.reprisePossible || status.statut === 'refusee';
}

/**
 * Le lien profond qui ramène dans l'application — **écrit une fois**.
 *
 * La page web de retour est le seul endroit d'où l'on repart vers
 * l'application : `jp://verification` correspond à la route `app/verification`
 * d'`expo-router`, avec le schéma déclaré dans `app.json`. Recopier cette
 * chaîne dans le web la ferait survivre à un renommage de la route, et le
 * bouton « Ouvrir l'application JP » ouvrirait alors l'accueil.
 */
export const APP_DEEP_LINK = 'jp://verification';

/**
 * L'état annoncé par la page de retour, lu dans l'adresse.
 *
 * **Une valeur absente vaut « reçu »**, pas « invalide » : c'est le cas
 * nominal, et un lien tapé à la main ou nettoyé par un client de messagerie ne
 * doit pas afficher une erreur rouge à quelqu'un qui vient de finir sa
 * vérification. Une valeur INCONNUE, en revanche, dit que le lien a été
 * fabriqué ailleurs — celle-là est traitée comme invalide.
 */
export const RETURN_STATES = ['recu', 'interrompu', 'invalide'] as const;
export type ReturnState = (typeof RETURN_STATES)[number];

export function returnStateFrom(search: string): ReturnState {
  const brut = new URLSearchParams(search).get('etat');
  if (brut === null || brut === '') return 'recu';
  return (RETURN_STATES as readonly string[]).includes(brut) ? (brut as ReturnState) : 'invalide';
}

// ═══════════════════════════════════════════════════════════════════════════
// Le numéro Mobile Money
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Ramène une saisie à dix chiffres.
 *
 * **Trois formes circulent réellement à Madagascar** et une personne colle
 * l'une des trois sans y penser : `034 12 345 67`, `+261 34 12 345 67`,
 * `261341234567`. Refuser les deux dernières ferait retaper un numéro
 * parfaitement juste — c'est le genre de friction qui fait abandonner une
 * vérification qu'on avait décidé de faire.
 *
 * Ne valide rien : c'est `msisdnPlausible` qui juge, et le serveur qui tranche.
 */
export function normalizeMsisdn(input: string): string {
  const chiffres = input.replace(/\D/g, '');
  // `261` est l'indicatif du pays : `+261 34…` et `0034…` désignent le même
  // numéro que `034…`.
  const sansIndicatif = chiffres.startsWith('261') ? chiffres.slice(3) : chiffres;
  return sansIndicatif.startsWith('0') ? sansIndicatif : `0${sansIndicatif}`;
}

/** L'affichage de la maquette : `034 12 345 67`. Jamais ce qui part au serveur. */
export function formatMsisdn(digits: string): string {
  const d = digits.replace(/\D/g, '').slice(0, 10);
  const groupes = [d.slice(0, 3), d.slice(3, 5), d.slice(5, 8), d.slice(8, 10)];
  return groupes.filter((g) => g.length > 0).join(' ');
}

/** Dix chiffres, un zéro devant — le contrat, pas plus strict *(voir `msisdn`)*. */
export function msisdnPlausible(input: string): boolean {
  return verification.msisdn.safeParse(normalizeMsisdn(input)).success;
}

export function holderPlausible(input: string): boolean {
  return verification.accountHolder.safeParse(input).success;
}

// ═══════════════════════════════════════════════════════════════════════════
// Le formulaire de dépôt
// ═══════════════════════════════════════════════════════════════════════════

export interface DepositFailure {
  readonly code: string;
  /** Déjà traduit par le serveur, dans la langue annoncée à l'envoi. */
  readonly message: string;
}

export interface VerificationState {
  /** Tel que saisi, espaces compris — ce que l'utilisatrice voit. */
  readonly msisdn: string;
  readonly holder: string;
  readonly pending: boolean;
  readonly offline: boolean;
  readonly failure: DepositFailure | null;
  /**
   * Le dernier état connu du dossier. **Conservé hors ligne** : c'est ce que
   * l'écran montre derrière le bandeau, grisé, plutôt qu'une page blanche.
   */
  readonly status: verification.StatusResponse | null;
  /** L'URL du prestataire, en mémoire uniquement — jamais rangée nulle part. */
  readonly providerUrl: string | null;
}

export function initialVerificationState(): VerificationState {
  return {
    msisdn: '',
    holder: '',
    pending: false,
    offline: false,
    failure: null,
    status: null,
    providerUrl: null,
  };
}

export type VerificationAction =
  | { readonly type: 'setMsisdn'; readonly value: string }
  | { readonly type: 'setHolder'; readonly value: string }
  | { readonly type: 'submitStarted' }
  | { readonly type: 'statusLoaded'; readonly status: verification.StatusResponse }
  | { readonly type: 'sessionOpened'; readonly url: string }
  | { readonly type: 'providerUrlForgotten' }
  | { readonly type: 'failed'; readonly failure: DepositFailure }
  | { readonly type: 'wentOffline' }
  | { readonly type: 'cameOnline' };

export function reduceVerification(
  state: VerificationState,
  action: VerificationAction,
): VerificationState {
  switch (action.type) {
    case 'setMsisdn':
      // L'affichage est reformaté à chaque frappe, l'erreur tombe : elle
      // portait sur la valeur précédente et accuserait la nouvelle à tort.
      return { ...state, msisdn: formatMsisdn(normalizeMsisdn(action.value)), failure: null };

    case 'setHolder':
      return { ...state, holder: action.value, failure: null };

    case 'submitStarted':
      return { ...state, pending: true, failure: null };

    case 'statusLoaded':
      return {
        ...state,
        pending: false,
        offline: false,
        failure: null,
        status: action.status,
        // L'URL du serveur remplace celle qu'on tenait : une tentative neuve
        // rend l'ancienne morte, et proposer un lien mort est pire que rien.
        providerUrl: action.status.url,
      };

    case 'sessionOpened':
      return { ...state, pending: false, failure: null, providerUrl: action.url };

    case 'providerUrlForgotten':
      // Appelé une fois le navigateur ouvert. Le lien est un droit au porteur :
      // le garder en mémoire après usage n'apporte rien et l'expose au prochain
      // instantané d'état.
      return { ...state, providerUrl: null };

    case 'failed':
      // La saisie reste à l'écran. Retaper un numéro parce que le serveur a
      // répondu 500 est le moment où l'on referme l'application.
      return { ...state, pending: false, failure: action.failure };

    case 'wentOffline':
      // Hors ligne EFFACE l'erreur — une requête jamais partie n'est pas un
      // refus du serveur, et les deux affichés ensemble se contredisent. Le
      // statut, lui, est CONSERVÉ : c'est le dernier état connu.
      return { ...state, pending: false, offline: true, failure: null };

    case 'cameOnline':
      return { ...state, offline: false };
  }
}

/**
 * Le bouton « Continuer » est-il actionnable ?
 *
 * **Hors ligne désactive toujours.** Le parcours qui suit s'ouvre dans un
 * navigateur et demande du réseau de bout en bout : laisser partir le dépôt
 * pour échouer trente secondes plus tard, ou pire, ouvrir une page blanche
 * chez le prestataire, est un mauvais service.
 */
export function canDeposit(state: VerificationState): boolean {
  if (state.pending || state.offline) return false;
  return msisdnPlausible(state.msisdn) && holderPlausible(state.holder);
}
