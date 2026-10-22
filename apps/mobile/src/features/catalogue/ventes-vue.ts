/** F1.19 (design §4) — « Mes ventes », sans écran. */
import type { dashboard } from '@jp/contracts';

import { formaterMontant } from './formulaire.js';
import type { LibellesArticle } from './libelles.js';

/** Le pour mille en pourcentage entier (700 ‰ → 70). */
export const pourcent = (pourMille: number) => Math.round(pourMille / 10);

export interface LigneVentes {
  readonly libelle: string;
  /** « — » pour une origine à zéro. */
  readonly commandes: string;
  readonly chiffre: string;
  /** Ce que lit le lecteur d'écran (« — » serait lu « tiret »). */
  readonly lu: string;
}

export function lignesVentes(
  l: LibellesArticle,
  t: dashboard.TableauDeBord,
): {
  readonly titre: string;
  readonly lignes: readonly LigneVentes[];
  readonly total: LigneVentes;
} {
  const ligne = (libelle: string, orders: number, revenue: number): LigneVentes => {
    if (orders === 0) {
      return {
        libelle,
        commandes: '—',
        chiffre: '',
        lu: l.aucuneCommande.replace('{origine}', libelle),
      };
    }
    // Revue — « 1 commande », pas « 1 commandes ».
    const commandes = orders === 1 ? l.commandeUne : l.commandes.replace('{n}', String(orders));
    const chiffre = `${formaterMontant(revenue)} Ar`;
    return { libelle, commandes, chiffre, lu: `${libelle} : ${commandes}, ${chiffre}` };
  };
  return {
    // Revue — « aucune vente » d'après les COMMANDES : des commandes à 0 Ar
    // (remise totale) ne sont pas « aucune vente ».
    titre:
      t.total.orders === 0 || t.partHorsDirectPourMille === null
        ? t.total.orders === 0
          ? l.aucuneVente
          : l.horsDirect.replace('{p}', '0')
        : l.horsDirect.replace('{p}', String(pourcent(t.partHorsDirectPourMille))),
    lignes: t.origines.map((o) => ligne(l.origines[o.origin], o.orders, o.revenueAriary)),
    total: ligne(l.total, t.total.orders, t.total.revenueAriary),
  };
}
