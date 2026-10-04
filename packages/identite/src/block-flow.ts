/**
 * F0.12 — l'écran « Personnes bloquées », sans écran
 *
 * Spec : `docs/specs/F0.12-blocage.md` §6. Un réducteur pur : charger, la
 * page suivante, débloquer tout de suite avec retour de la ligne si le
 * serveur refuse, hors ligne.
 */
import type { block } from '@jp/contracts';

export interface BlockListState {
  readonly status: 'loading' | 'ready' | 'failed';
  readonly items: readonly block.BlockedUser[];
  readonly next: string | null;
  readonly loadingMore: boolean;
  readonly offline: boolean;
  /**
   * Les lignes retirées en attendant la réponse du serveur : un échec les
   * remet, à leur place dans l'ordre du serveur (`byServerOrder`).
   */
  readonly removed: ReadonlyMap<string, block.BlockedUser>;
  /**
   * Les personnes débloquées avec succès depuis l'ouverture de l'écran. Une
   * lecture partie AVANT le `DELETE` et revenue APRÈS sa réponse les
   * porterait encore : on les filtre (défaut trouvé en revue). Gardé tant que
   * l'écran vit — on ne rebloque pas depuis cet écran.
   */
  readonly unblocked: ReadonlySet<string>;
  readonly notice: 'unblock-failed' | 'more-failed' | null;
}

export type BlockListAction =
  | { readonly type: 'load-start' }
  | { readonly type: 'load-ok'; readonly page: block.BlockList }
  | { readonly type: 'load-failed' }
  | { readonly type: 'more-start' }
  | { readonly type: 'more-ok'; readonly page: block.BlockList }
  | { readonly type: 'more-failed' }
  | { readonly type: 'unblock-start'; readonly userId: string }
  | { readonly type: 'unblock-ok'; readonly userId: string }
  | { readonly type: 'unblock-failed'; readonly userId: string }
  | { readonly type: 'offline' }
  | { readonly type: 'online' }
  | { readonly type: 'read-notice' };

export const initialBlockListState: BlockListState = {
  status: 'loading',
  items: [],
  next: null,
  loadingMore: false,
  offline: false,
  removed: new Map(),
  unblocked: new Set(),
  notice: null,
};

/**
 * L'ordre du serveur (spec D3) : du plus récent au plus ancien, puis
 * l'identifiant décroissant. Une ligne remise après un échec y retrouve SA
 * place, même si d'autres lignes sont parties ou arrivées entre-temps — un
 * index mémorisé au moment de l'appui pointerait dans une liste qui n'existe
 * plus (défaut trouvé en revue).
 */
export function byServerOrder(a: block.BlockedUser, b: block.BlockedUser): number {
  if (a.blockedAt !== b.blockedAt) return b.blockedAt - a.blockedAt;
  return a.userId < b.userId ? 1 : a.userId > b.userId ? -1 : 0;
}

/** Ni en cours de déblocage, ni débloquée : la ligne peut s'afficher. */
function affichable(state: BlockListState) {
  return (e: block.BlockedUser) => !state.removed.has(e.userId) && !state.unblocked.has(e.userId);
}

export function reduceBlockList(state: BlockListState, action: BlockListAction): BlockListState {
  switch (action.type) {
    case 'load-start':
      // La liste déjà affichée reste pendant un rechargement : l'effacer ferait
      // clignoter l'écran à chaque retour de réseau.
      return { ...state, status: state.items.length > 0 ? 'ready' : 'loading', notice: null };
    case 'load-ok':
      return {
        ...state,
        status: 'ready',
        items: action.page.elements.filter(affichable(state)),
        next: action.page.curseurSuivant,
      };
    case 'load-failed':
      return state.items.length > 0 ? state : { ...state, status: 'failed' };
    case 'more-start':
      return { ...state, loadingMore: true, notice: null };
    case 'more-ok': {
      const deja = new Set(state.items.map((e) => e.userId));
      const peutAfficher = affichable(state);
      const suite = action.page.elements.filter((e) => !deja.has(e.userId) && peutAfficher(e));
      return {
        ...state,
        loadingMore: false,
        items: [...state.items, ...suite],
        next: action.page.curseurSuivant,
      };
    }
    case 'more-failed':
      return { ...state, loadingMore: false, notice: 'more-failed' };
    case 'unblock-start': {
      const item = state.items.find((e) => e.userId === action.userId);
      if (item === undefined) return state;
      const removed = new Map(state.removed);
      removed.set(action.userId, item);
      return {
        ...state,
        items: state.items.filter((e) => e.userId !== action.userId),
        removed,
        notice: null,
      };
    }
    case 'unblock-ok': {
      if (!state.removed.has(action.userId)) return state;
      const removed = new Map(state.removed);
      removed.delete(action.userId);
      const unblocked = new Set(state.unblocked);
      unblocked.add(action.userId);
      return { ...state, removed, unblocked };
    }
    case 'unblock-failed': {
      const retire = state.removed.get(action.userId);
      if (retire === undefined) return state;
      const removed = new Map(state.removed);
      removed.delete(action.userId);
      const items = [...state.items, retire].sort(byServerOrder);
      return { ...state, items, removed, notice: 'unblock-failed' };
    }
    case 'offline':
      return { ...state, offline: true };
    case 'online':
      return { ...state, offline: false };
    case 'read-notice':
      return { ...state, notice: null };
  }
}

/** Débloquer demande le réseau : hors ligne, le bouton est désactivé (§6). */
export function canUnblock(state: BlockListState): boolean {
  return !state.offline;
}

export function canLoadMore(state: BlockListState): boolean {
  return state.next !== null && !state.loadingMore && !state.offline;
}

/** L'état vide n'en est un que s'il n'y a plus rien à charger derrière. */
export function isEmpty(state: BlockListState): boolean {
  return state.status === 'ready' && state.items.length === 0 && state.next === null;
}
