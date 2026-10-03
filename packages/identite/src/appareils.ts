/**
 * La machine à états de « Appareils connectés » — F0.2
 *
 * Ce n'est pas un assistant en trois écrans comme la connexion : c'est une
 * liste et deux actions destructives. Ce qui mérite un réducteur, ce ne sont
 * donc pas les étapes — c'est **l'enchaînement qui traverse trois refus
 * possibles** :
 *
 *     appui « Déconnecter » → confirmation → 403 → preuve d'identité → rejeu
 *
 * Écrit à la main dans un écran, cet enchaînement produit toujours le même
 * défaut : l'action en attente est perdue entre le 403 et la preuve, et la
 * personne doit tout recommencer après avoir tapé son mot de passe. Ici,
 * l'action voyage DANS l'état — c'est la seule façon de garantir qu'on rejoue
 * exactement ce qui avait été demandé.
 *
 * Réducteur pur : aucun appel réseau, aucun React.
 */
import type { auth } from '@jp/contracts';

import type { Failure } from './flow.js';
import { withCount } from './labels.js';

export type Session = auth.SessionSummary;

/**
 * Ce qu'on s'apprête à faire.
 *
 * Le libellé de l'appareil est porté par l'action, et non relu dans la liste
 * au moment de l'afficher : entre la confirmation et le rejeu, la liste a pu
 * être rechargée et la ligne disparaître. Un dialogue qui annonce « »
 * n'annonce rien.
 */
export type ActionAppareil =
  | { readonly type: 'un'; readonly id: string; readonly appareil: string }
  | { readonly type: 'tous'; readonly nombre: number };

export interface DevicesState {
  /** `null` tant qu'aucune liste n'est jamais arrivée — à distinguer d'une liste vide. */
  readonly sessions: readonly Session[] | null;
  readonly pending: boolean;
  /** Une révocation est en vol : les deux actions se désactivent, pas la liste. */
  readonly working: boolean;
  readonly offline: boolean;
  readonly failure: Failure | null;
  /** L'action montrée par le dialogue de confirmation. */
  readonly confirmation: ActionAppareil | null;
  /**
   * L'action en cours d'envoi — **le maillon qui manque toujours** quand cet
   * enchaînement est écrit à la main. Sans elle, le 403 arrive alors que le
   * dialogue est déjà refermé, et plus personne ne sait ce qu'on voulait faire.
   */
  readonly enCours: ActionAppareil | null;
  /** L'action mise en attente par un 403, le temps de prouver son identité. */
  readonly proof: ActionAppareil | null;
  /** Le nombre annoncé par la bannière verte, ou `null` si elle est fermée. */
  readonly revoked: number | null;
}

export function initialDevicesState(): DevicesState {
  return {
    sessions: null,
    pending: false,
    working: false,
    offline: false,
    failure: null,
    confirmation: null,
    enCours: null,
    proof: null,
    revoked: null,
  };
}

export type DevicesAction =
  | { readonly type: 'loadStarted' }
  | { readonly type: 'loaded'; readonly sessions: readonly Session[] }
  | { readonly type: 'failed'; readonly failure: Failure }
  | { readonly type: 'wentOffline' }
  | { readonly type: 'cameOnline' }
  | { readonly type: 'askConfirm'; readonly action: ActionAppareil }
  | { readonly type: 'cancelConfirm' }
  | { readonly type: 'revokeStarted'; readonly action: ActionAppareil }
  | { readonly type: 'proofRequired' }
  | { readonly type: 'proofDone' }
  | { readonly type: 'proofCancelled' }
  | { readonly type: 'revoked'; readonly action: ActionAppareil; readonly nombre: number }
  | { readonly type: 'dismissBanner' };

export function reduceDevices(state: DevicesState, action: DevicesAction): DevicesState {
  switch (action.type) {
    case 'loadStarted':
      return { ...state, pending: true, failure: null };

    case 'loaded':
      return { ...state, pending: false, failure: null, offline: false, sessions: action.sessions };

    case 'failed':
      // L'action tentée est abandonnée : une erreur métier ne se répare pas en
      // la rejouant telle quelle, et la garder en attente ferait repartir la
      // même requête au prochain geste sans rapport.
      return { ...state, pending: false, working: false, enCours: null, failure: action.failure };

    case 'wentOffline':
      // La liste déjà reçue est CONSERVÉE — c'est le quatrième état de
      // `@jp/ui` : hors ligne montre ce qu'on avait, pas une page blanche.
      return {
        ...state,
        pending: false,
        working: false,
        enCours: null,
        offline: true,
        failure: null,
      };

    case 'cameOnline':
      return { ...state, offline: false };

    case 'askConfirm':
      // La bannière de succès se ferme : elle parlait de l'action précédente.
      return { ...state, confirmation: action.action, revoked: null, failure: null };

    case 'cancelConfirm':
      return { ...state, confirmation: null };

    case 'revokeStarted':
      // La confirmation se referme dès l'envoi — garder le dialogue ouvert
      // pendant l'appel invite à appuyer deux fois — mais l'action, elle,
      // passe dans `enCours` au lieu d'être jetée.
      return { ...state, confirmation: null, enCours: action.action, working: true, failure: null };

    case 'proofRequired':
      // L'action glisse de `enCours` à `proof` SANS être perdue. C'est tout
      // l'objet de ce réducteur.
      return { ...state, working: false, proof: state.enCours, enCours: null };

    case 'proofDone':
      // La preuve est faite : l'action revient en `enCours`, l'écran de preuve
      // se referme, et le hook n'a plus qu'à la rejouer.
      return { ...state, working: true, failure: null, enCours: state.proof, proof: null };

    case 'proofCancelled':
      return { ...state, proof: null, enCours: null, working: false };

    case 'revoked':
      return {
        ...state,
        working: false,
        enCours: null,
        proof: null,
        confirmation: null,
        failure: null,
        revoked: action.nombre,
        // Les rangées disparaissent TOUT DE SUITE, sans recharger : le serveur
        // vient de confirmer, et un aller-retour de plus sur un réseau lent
        // laisserait à l'écran des appareils qu'on vient de couper.
        sessions: state.sessions ? sansLesRevoquees(state.sessions, action.action) : null,
      };

    case 'dismissBanner':
      return { ...state, revoked: null };
  }
}

/** Ce que la liste devient après une coupure — l'appareil courant survit toujours *(RG-8)*. */
export function sansLesRevoquees(
  sessions: readonly Session[],
  action: ActionAppareil,
): readonly Session[] {
  return action.type === 'un'
    ? sessions.filter((s) => s.id !== action.id)
    : sessions.filter((s) => s.courante);
}

/** Les appareils AUTRES que celui-ci — ce que « tout déconnecter » va couper. */
export function autresAppareils(sessions: readonly Session[]): readonly Session[] {
  return sessions.filter((s) => !s.courante);
}

/**
 * Le bouton « Déconnecter tous les autres appareils » a-t-il lieu d'être ?
 *
 * Avec un seul appareil, il ne couperait rien. L'afficher inactif serait pire
 * qu'inutile : il suggérerait qu'il y a quelque chose à couper.
 */
export function peutToutDeconnecter(sessions: readonly Session[] | null): boolean {
  return sessions !== null && autresAppareils(sessions).length > 0;
}

/** Le chemin de la route qui exécute une action — un seul endroit où l'écrire. */
export function cheminRevocation(action: ActionAppareil): string {
  return action.type === 'un' ? `/identite/sessions/${action.id}` : '/identite/sessions';
}

/**
 * La rangée montre-t-elle un navigateur plutôt qu'un téléphone ?
 *
 * **Une icône, pas une vérité.** Le libellé vient de l'appareil : il peut
 * mentir, et cette fonction se trompera alors de silhouette. C'est sans
 * conséquence — l'icône aide à repérer une ligne dans une liste de trois, elle
 * ne prouve rien. Tout ce qui prouve quelque chose ici vient du serveur.
 */
export function estNavigateur(appareil: string): boolean {
  return /navigateur|chrome|firefox|safari|edge|opera|browser/i.test(appareil);
}

const MINUTE = 60_000;
const HEURE = 60 * MINUTE;
const JOUR = 24 * HEURE;

/**
 * « Actif maintenant », « Il y a 3 jours » — la seconde ligne d'une rangée.
 *
 * **La granularité réelle est de quinze minutes**, et il faut le savoir pour
 * comprendre pourquoi cette fonction ne descend jamais sous « il y a quelques
 * minutes » : `derniere_utilisation_le` n'est écrite qu'à la rotation. L'écrire
 * à chaque requête ferait une écriture en base par requête, sur la ligne la
 * plus sollicitée du compte. Afficher « il y a 12 secondes » serait donc une
 * précision inventée.
 *
 * `derniereActivite` à `null` n'est pas un cas limite : c'est l'état de toute
 * session pendant son premier quart d'heure.
 */
export function libelleDerniereActivite(
  session: Session,
  labels: {
    readonly lastActiveNow: string;
    readonly lastActiveMinutes: string;
    readonly lastActiveHours: string;
    readonly lastActiveDays: string;
    readonly lastActiveLong: string;
    readonly lastActiveRecent: string;
  },
  now: number,
): string {
  // L'appareil courant est actif par définition : c'est lui qui affiche
  // l'écran. Lui appliquer la granularité de quinze minutes le ferait dire
  // « actif il y a quelques minutes » à quelqu'un qui le tient en main.
  if (session.courante) return labels.lastActiveNow;
  if (session.derniereActivite === null) return labels.lastActiveRecent;

  const ecart = Math.max(0, now - session.derniereActivite);
  if (ecart < HEURE) return labels.lastActiveMinutes;
  if (ecart < JOUR) return withCount(labels.lastActiveHours, Math.floor(ecart / HEURE));
  if (ecart < 30 * JOUR) return withCount(labels.lastActiveDays, Math.floor(ecart / JOUR));
  return labels.lastActiveLong;
}
