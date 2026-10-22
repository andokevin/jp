/**
 * F5.11 — le fil de remise côté écran, logique pure. Les jours et les heures
 * sont ceux de Madagascar (UTC+3, sans heure d'été), comme la frise.
 */
import { order } from '@jp/contracts';
import { ApiRequestFailed, Offline } from '@jp/identite';

import type { LibellesCommande } from './libelles.js';

const DECALAGE_MG_MS = 3 * 60 * 60 * 1000;

/** Les pastilles d'heure : de 8 h à 18 h. */
export const HEURES = [8, 10, 12, 14, 16, 18] as const;
/** Les pastilles de jour : aujourd'hui et les six suivants. */
export const JOURS_PROPOSES = 7;

/** Le lien « Point de remise » : dès que la commande est payée (la frise commence). */
export const remiseOuverte = (c: Pick<order.Order, 'timeline'>): boolean => c.timeline.length > 0;

export type EtatPoint = 'aucun' | 'attendAutre' | 'aAccepter' | 'convenu';

export function etatPoint(f: Pick<order.HandoverThread, 'point'>): EtatPoint {
  if (!f.point) return 'aucun';
  if (f.point.agreedAt) return 'convenu';
  return f.point.proposedByMe ? 'attendAutre' : 'aAccepter';
}

/** « Miora », ou « la boutique » / « l'acheteuse » sans nom. */
export function nomAutre(
  f: Pick<order.HandoverThread, 'counterpart'>,
  l: LibellesCommande,
  pourBoutique: boolean,
): string {
  return f.counterpart.name ?? (pourBoutique ? l.lAcheteuse : l.laBoutique);
}

/** La phrase sous le lieu et le moment. */
export function phrasePoint(
  f: Pick<order.HandoverThread, 'point' | 'counterpart'>,
  l: LibellesCommande,
  pourBoutique: boolean,
  date: (iso: string) => string,
): string {
  const nom = nomAutre(f, l, pourBoutique);
  switch (etatPoint(f)) {
    case 'aucun':
      return l.remiseAucun;
    case 'attendAutre':
      return l.remiseProposeParVous.replace('{nom}', nom);
    case 'aAccepter':
      return l.remiseProposePar.replace('{nom}', nom);
    case 'convenu':
      return l.remiseConvenu.replace('{date}', date(f.point!.agreedAt!));
  }
}

/** Minuit (heure de Madagascar) du jour `decalage`, en millisecondes UTC. */
function minuitMg(maintenant: Date, decalage: number): number {
  const mg = new Date(maintenant.getTime() + DECALAGE_MG_MS);
  return (
    Date.UTC(mg.getUTCFullYear(), mg.getUTCMonth(), mg.getUTCDate() + decalage) - DECALAGE_MG_MS
  );
}

/** Le moment choisi, en ISO (UTC). */
export function moment(maintenant: Date, decalage: number, heure: number): string {
  return new Date(minuitMg(maintenant, decalage) + heure * 60 * 60 * 1000).toISOString();
}

/** « Aujourd'hui », « Demain », puis « ven. 15 ». */
export function joursProposes(
  maintenant: Date,
  l: LibellesCommande,
): readonly { readonly decalage: number; readonly libelle: string }[] {
  return Array.from({ length: JOURS_PROPOSES }, (_, decalage) => {
    if (decalage === 0) return { decalage, libelle: l.aujourdhui };
    if (decalage === 1) return { decalage, libelle: l.demain };
    const d = new Date(minuitMg(maintenant, decalage) + DECALAGE_MG_MS);
    return { decalage, libelle: `${l.joursCourts[d.getUTCDay()] ?? ''} ${d.getUTCDate()}` };
  });
}

/** Les heures encore à venir ce jour-là : aujourd'hui, celles déjà passées tombent. */
export function heuresDisponibles(maintenant: Date, decalage: number): readonly number[] {
  return HEURES.filter((h) => new Date(moment(maintenant, decalage, h)) > maintenant);
}

/** La proposition à envoyer, ou `null` tant qu'il manque le lieu, le jour ou l'heure. */
export function saisiePoint(
  lieu: string,
  decalage: number | null,
  heure: number | null,
  maintenant: Date,
): order.HandoverPointPropose | null {
  const l = lieu.trim();
  if (l.length < 2 || decalage === null || heure === null) return null;
  if (!heuresDisponibles(maintenant, decalage).includes(heure)) return null;
  return {
    location: l.slice(0, order.HANDOVER_LOCATION_MAX),
    time: moment(maintenant, decalage, heure),
  };
}

/** Le message d'une erreur du fil, dans la langue de l'écran. */
export function erreurRemise(e: unknown, l: LibellesCommande): string {
  if (e instanceof Offline) return l.horsLigne;
  const code = e instanceof ApiRequestFailed ? e.body?.code : undefined;
  return code && code in l.remiseErreurs
    ? l.remiseErreurs[code as keyof LibellesCommande['remiseErreurs']]
    : l.erreur;
}
