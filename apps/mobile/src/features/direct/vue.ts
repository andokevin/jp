/** V2-4a — le direct côté écran, logique pure (testée sans React Native). */
import type { live } from '@jp/contracts';

import type { LibellesDirect } from './libelles.js';

/** Au plus tant de messages gardés à l'écran : un direct de deux heures ne remplit pas la mémoire. */
export const MESSAGES_GARDES = 200;

/**
 * Ajoute les messages relus à ceux déjà affichés : sans doublon (une
 * relecture après une coupure peut en rendre un déjà vu), dans l'ordre des
 * identifiants (UUID v7, croissants dans le temps), les plus anciens oubliés.
 * Un message déjà affiché est remplacé par sa version relue (masqué depuis).
 */
export function fusionnerMessages(
  affiches: readonly live.LiveMessage[],
  relus: readonly live.LiveMessage[],
): readonly live.LiveMessage[] {
  if (relus.length === 0) return affiches;
  const parId = new Map(affiches.map((m) => [m.id, m]));
  for (const m of relus) parId.set(m.id, m);
  return [...parId.values()]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(-MESSAGES_GARDES);
}

/** L'identifiant du dernier message affiché : la relecture repart de là. */
export function dernierId(messages: readonly live.LiveMessage[]): string | undefined {
  return messages.at(-1)?.id;
}

/** « 12:04 », « 1:02:03 » — le temps écoulé depuis le début du direct. */
export function chrono(startedAt: string | null, maintenant: Date): string {
  if (!startedAt) return '0:00';
  const s = Math.max(0, Math.floor((maintenant.getTime() - new Date(startedAt).getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

export type QuandDirect = 'maintenant' | 'dans1h' | 'ce_soir' | 'demain';
export const QUANDS: readonly QuandDirect[] = ['maintenant', 'dans1h', 'ce_soir', 'demain'];

/**
 * La date de début d'un choix rapide, ou `undefined` (maintenant). « Ce
 * soir » : 19 h, à l'heure du téléphone ; passé 18 h, il devient demain 19 h.
 */
export function debutDe(q: QuandDirect, maintenant: Date): string | undefined {
  if (q === 'maintenant') return undefined;
  if (q === 'dans1h') return new Date(maintenant.getTime() + 3_600_000).toISOString();
  const soir = new Date(maintenant);
  soir.setHours(19, 0, 0, 0);
  if (q === 'demain' || maintenant.getHours() >= 18) soir.setDate(soir.getDate() + 1);
  return soir.toISOString();
}

/** Ajoute ou retire un article de la sélection, l'ordre d'ajout gardé. */
export function basculerArticle(ids: readonly string[], id: string): readonly string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

/** Le libellé de l'état, pour la pastille. */
export function libelleStatut(l: LibellesDirect, s: live.LivePublic['status']): string {
  return l.statuts[s];
}

/** L'auteur d'un message : la boutique, un prénom, ou « Une cliente ». */
export function auteur(l: LibellesDirect, m: live.LiveMessage, boutique: string): string {
  if (m.fromShop) return boutique;
  return m.author ?? l.cliente;
}

/** « 4 vendus · 210 000 Ar » — la ligne d'en-tête du bilan. */
export function resumeBilan(
  l: LibellesDirect,
  b: live.LiveReport,
  montant: (n: number) => string,
): string {
  return `${l.vendus(b.soldCount)} · ${montant(b.revenue)} Ar`;
}
