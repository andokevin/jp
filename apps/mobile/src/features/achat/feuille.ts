/**
 * F1.15 (D3) — la feuille « Je prends », en machine à états PURE.
 *
 * Partagée direct et catalogue (RA-1) : rien ici ne connaît un direct. Le
 * composant `FeuilleJePrends` affiche l'état ; toutes les décisions — quelle
 * taille présélectionner, jusqu'où la quantité monte, ce que veut dire une
 * réponse du serveur — sont prises ici, et éprouvées sans React.
 *
 *   choix ──envoyer──▶ envoi ──201──▶ reservee
 *     ▲                  ├──202──▶ enFile
 *     │                  ├──409 stock──▶ rupture ──choisir une autre──▶ choix
 *     │                  ├──409 encaissement / impossible──▶ indisponible
 *     └──réessayer───────┴──réseau, 5xx──▶ erreur
 *
 *   reservee ──relue « expired »──▶ expiree ──reprendre──▶ envoi   (F3.10)
 */
import { article, type reservation, type storefront } from '@jp/contracts';
import { ApiRequestFailed, Offline } from '@jp/identite';

export type VarianteFeuille = storefront.PublicVariant;

/** RA-5 — jamais plus de 10 (plafond de la réservation, F1.10). */
export const QUANTITE_MAX = 10;

export type MotifIndisponible = 'encaissement' | 'impossible';

export type EtatFeuille =
  | {
      readonly etape: 'choix';
      readonly variantId: string | null;
      readonly quantite: number;
      /**
       * Revue — la reprise après inscription : la variante est gardée même si
       * la fiche relue la dit épuisée. C'est normal — la réservation de
       * l'acheteuse elle-même compte dans le réservé. Le serveur tranche (RR-4).
       */
      readonly reprise?: true;
    }
  | { readonly etape: 'envoi'; readonly variantId: string; readonly quantite: number }
  | { readonly etape: 'reservee'; readonly reservation: reservation.Reservation }
  | { readonly etape: 'enFile'; readonly reservation: reservation.Reservation }
  /** F3.10 — le serveur l'a dite expirée ; « Reprendre » renvoie la même demande. */
  | { readonly etape: 'expiree'; readonly reservation: reservation.Reservation }
  /** La variante demandée vient de partir ; `variantId` : laquelle. */
  | { readonly etape: 'rupture'; readonly variantId: string }
  | { readonly etape: 'indisponible'; readonly motif: MotifIndisponible }
  | {
      readonly etape: 'erreur';
      readonly horsLigne: boolean;
      readonly variantId: string;
      readonly quantite: number;
    };

/** Les tailles du profil (F0.5) — toutes facultatives. */
export interface TaillesProfil {
  readonly haut?: string | null;
  readonly bas?: string | null;
  readonly pointure?: number | null;
}

const disponibles = (vs: readonly VarianteFeuille[]) => vs.filter((v) => !v.soldOut);

/**
 * RA-4 — la variante à présélectionner : celle dont la taille est une des
 * tailles du profil (haut, puis bas, puis pointure) ; sinon la seule
 * disponible ; sinon aucune. Jamais une épuisée.
 */
export function taillePreferee(
  variantes: readonly VarianteFeuille[],
  profil: TaillesProfil | null,
): string | null {
  const libres = disponibles(variantes);
  if (profil) {
    const voulues = [profil.haut, profil.bas, profil.pointure?.toString()]
      .filter((t): t is string => typeof t === 'string' && t.trim() !== '')
      .map(article.normaliserTaille);
    for (const t of voulues) {
      const v = libres.find((x) => article.normaliserTaille(x.size) === t);
      if (v) return v.id;
    }
  }
  return libres.length === 1 ? libres[0]!.id : null;
}

/** RA-5 — le plus haut choix de quantité pour une variante. */
export function quantiteMax(v: VarianteFeuille | undefined): number {
  return v ? Math.max(0, Math.min(v.available, QUANTITE_MAX)) : 0;
}

/** RA-5 — à 1 (ou moins), pas de sélecteur : il n'y a rien à choisir. */
export const quantiteDemandee = (v: VarianteFeuille | undefined) => quantiteMax(v) > 1;

const borner = (q: number, v: VarianteFeuille | undefined) =>
  Math.max(1, Math.min(Math.trunc(q), Math.max(1, quantiteMax(v))));

/**
 * L'état d'ouverture. `reprise` (retour après inscription, F1.15 D4) prime
 * sur la préférence : l'acheteuse retrouve exactement son choix.
 */
export function etatInitial(
  variantes: readonly VarianteFeuille[],
  preferee: string | null,
  reprise?: { readonly variantId: string | null; readonly quantite: number },
): EtatFeuille {
  const libres = disponibles(variantes);
  // Revue — la variante reprise est gardée même « épuisée » : sa propre
  // réservation la rend indisponible aux autres, pas à elle.
  const reprise_ = reprise?.variantId
    ? variantes.find((v) => v.id === reprise.variantId)
    : undefined;
  if (reprise_ && reprise) {
    return {
      etape: 'choix',
      variantId: reprise_.id,
      quantite: Math.max(1, Math.min(Math.trunc(reprise.quantite), QUANTITE_MAX)),
      reprise: true,
    };
  }
  const id = libres.some((v) => v.id === preferee) ? preferee : null;
  const v = variantes.find((x) => x.id === id);
  return { etape: 'choix', variantId: id, quantite: borner(1, v) };
}

/**
 * Revue — le profil arrive parfois après l'ouverture : la taille préférée
 * s'applique alors, tant que rien n'a été choisi.
 */
export function appliquerPreferee(
  etat: EtatFeuille,
  variantes: readonly VarianteFeuille[],
  preferee: string | null,
): EtatFeuille {
  if (etat.etape !== 'choix' || etat.variantId !== null || !preferee) return etat;
  return choisir(etat, variantes, preferee);
}

/** Choisir une variante — une épuisée est inactive (R-A3) : l'état ne bouge pas. */
export function choisir(
  etat: EtatFeuille,
  variantes: readonly VarianteFeuille[],
  variantId: string,
): EtatFeuille {
  if (etat.etape !== 'choix' && etat.etape !== 'rupture' && etat.etape !== 'erreur') return etat;
  const v = variantes.find((x) => x.id === variantId);
  if (!v || v.soldOut) return etat;
  const q = etat.etape === 'rupture' ? 1 : etat.quantite;
  return { etape: 'choix', variantId, quantite: borner(q, v) };
}

export function changerQuantite(
  etat: EtatFeuille,
  variantes: readonly VarianteFeuille[],
  quantite: number,
): EtatFeuille {
  if (etat.etape !== 'choix') return etat;
  return {
    ...etat,
    quantite: borner(
      quantite,
      variantes.find((x) => x.id === etat.variantId),
    ),
  };
}

/** Le bouton « Je prends » de la feuille est-il actif ? */
export function peutEnvoyer(etat: EtatFeuille, variantes: readonly VarianteFeuille[]): boolean {
  // F3.10 — « Reprendre » : la même demande, le serveur tranche (stock, file).
  if (etat.etape === 'expiree') return true;
  if (etat.etape !== 'choix' && etat.etape !== 'erreur') return false;
  const v = variantes.find((x) => x.id === etat.variantId);
  if (!v || etat.quantite < 1) return false;
  if (etat.etape === 'choix' && etat.reprise) return etat.quantite <= QUANTITE_MAX;
  return !v.soldOut && etat.quantite <= quantiteMax(v);
}

/** L'envoi part : l'état le dit (bouton en attente, pas de double appui). */
export function envoyer(etat: EtatFeuille, variantes: readonly VarianteFeuille[]): EtatFeuille {
  if (!peutEnvoyer(etat, variantes)) return etat;
  if (etat.etape === 'expiree') {
    const r = etat.reservation;
    return { etape: 'envoi', variantId: r.variantId, quantite: r.quantity };
  }
  const e = etat as Extract<EtatFeuille, { etape: 'choix' | 'erreur' }>;
  return { etape: 'envoi', variantId: e.variantId!, quantite: e.quantite };
}

/**
 * Revue — après une rupture, la variante demandée peut rester disponible en
 * moindre quantité (`STOCK_INSUFFISANT` part aussi quand la quantité voulue
 * dépasse le stock) : « il n'en reste que n » et non « le dernier est
 * parti ». Lu sur la fiche RELUE.
 */
export function resteApresRupture(
  etat: EtatFeuille,
  variantes: readonly VarianteFeuille[],
): number {
  if (etat.etape !== 'rupture') return 0;
  return variantes.find((v) => v.id === etat.variantId)?.available ?? 0;
}

/**
 * RA-6 — ce que dit la réponse. La réponse du serveur décide, jamais le
 * disponible lu à l'ouverture de la fiche.
 */
export function issue(
  etat: EtatFeuille,
  resultat:
    | { readonly ok: true; readonly reservation: reservation.Reservation }
    | { readonly ok: false; readonly erreur: unknown },
): EtatFeuille {
  if (etat.etape !== 'envoi') return etat;
  if (resultat.ok) {
    return resultat.reservation.status === 'queued'
      ? { etape: 'enFile', reservation: resultat.reservation }
      : { etape: 'reservee', reservation: resultat.reservation };
  }
  const e = resultat.erreur;
  const code = e instanceof ApiRequestFailed ? e.body?.code : undefined;
  if (code === 'STOCK_INSUFFISANT') return { etape: 'rupture', variantId: etat.variantId };
  if (code === 'ENCAISSEMENT_INDISPONIBLE') return { etape: 'indisponible', motif: 'encaissement' };
  if (code === 'RESERVATION_IMPOSSIBLE') return { etape: 'indisponible', motif: 'impossible' };
  return {
    etape: 'erreur',
    horsLigne: e instanceof Offline,
    variantId: etat.variantId,
    quantite: etat.quantite,
  };
}

/** RA-6 — après une rupture : les AUTRES variantes encore disponibles (fiche relue). */
export function autresDisponibles(
  etat: EtatFeuille,
  variantes: readonly VarianteFeuille[],
): readonly VarianteFeuille[] {
  if (etat.etape !== 'rupture') return [];
  // La demandée d'abord si elle en a encore (en moindre quantité), puis les autres.
  const libres = disponibles(variantes);
  return [
    ...libres.filter((v) => v.id === etat.variantId),
    ...libres.filter((v) => v.id !== etat.variantId),
  ];
}

/**
 * La réservation relue (minuteur, file servie, expiration) fait avancer
 * l'étape — seulement si la feuille montre CETTE réservation. F3.10 :
 * expirée, la feuille le dit et propose « Reprendre » ; annulée, elle
 * revient au choix.
 */
export function apresRelecture(
  etat: EtatFeuille,
  r: reservation.Reservation | null,
  variantes: readonly VarianteFeuille[],
  preferee: string | null,
): EtatFeuille {
  if (etat.etape !== 'reservee' && etat.etape !== 'enFile') return etat;
  if (!r || r.id !== etat.reservation.id) return etat;
  if (r.status === 'active') return { etape: 'reservee', reservation: r };
  if (r.status === 'queued') return { etape: 'enFile', reservation: r };
  if (r.status === 'expired') return { etape: 'expiree', reservation: r };
  return etatInitial(variantes, preferee);
}
