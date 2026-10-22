/**
 * F5.2 — la frise de livraison, logique pure. **La même des deux côtés**
 * (R-L3) : seul le « par … » change selon qui lit. Les dates sont à l'heure
 * de Madagascar (UTC+3, sans heure d'été).
 */
import { order } from '@jp/contracts';

import type { LibellesCommande } from './libelles.js';

export type EtatEtape = 'fait' | 'courant' | 'avenir';

export interface EtapeFrise {
  readonly statut: order.TimelineStepStatus;
  readonly libelle: string;
  readonly date: string | null;
  readonly auteur: string | null;
  readonly etat: EtatEtape;
}

/** « 13 août · 14 h 30 » */
export function dateHeure(iso: string, l: LibellesCommande): string {
  const d = new Date(new Date(iso).getTime() + 3 * 60 * 60 * 1000);
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${d.getUTCDate()} ${l.moisCourts[d.getUTCMonth()] ?? ''} · ${d.getUTCHours()} h ${mm}`;
}

/**
 * Les cinq étapes : franchies (date, auteur), la dernière franchie
 * « courante », les suivantes à venir. Avant le paiement, ou une commande
 * annulée sans étape : rien (pas de frise).
 */
export function etapesFrise(
  c: Pick<order.Order, 'timeline' | 'shop' | 'status'>,
  l: LibellesCommande,
  pointDeVue: 'acheteuse' | 'boutique',
): EtapeFrise[] {
  if (c.timeline.length === 0) return [];
  const franchies = new Map(c.timeline.map((e) => [e.status, e]));
  const derniere = c.timeline[c.timeline.length - 1]!.status;
  const auteur = (by: 'buyer' | 'shop' | null): string | null => {
    if (by === null) return null;
    if ((by === 'buyer') === (pointDeVue === 'acheteuse')) return l.parVous;
    return by === 'shop' ? l.parBoutique.replace('{boutique}', c.shop.nom) : l.parAcheteuse;
  };
  return order.TIMELINE_STEPS.map((s) => {
    const e = franchies.get(s);
    return {
      statut: s,
      libelle: l.etapes[s],
      date: e ? dateHeure(e.at, l) : null,
      auteur: e ? auteur(e.by) : null,
      etat: !e ? 'avenir' : s === derniere ? 'courant' : 'fait',
    };
  });
}

/** F5.2 — le geste de la boutique sur cette commande, ou `null`. */
export function actionBoutique(
  c: Pick<order.Order, 'status'>,
  l: LibellesCommande,
): { readonly statut: 'preparing' | 'shipped' | 'delivered'; readonly libelle: string } | null {
  const suivant = order.SUIVANT_BOUTIQUE[c.status];
  return suivant ? { statut: suivant, libelle: l.actions[suivant] } : null;
}

/** F5.2 — « J'ai reçu mon colis » est-il proposé à l'acheteuse ? */
export const receptionProposee = (c: Pick<order.Order, 'status'>): boolean =>
  order.peutConfirmerReception(c.status);
