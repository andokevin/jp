/**
 * F4.1 — le bloc « paiement » de « Ma commande », en logique pure.
 *
 * L'écran ne décide jamais qu'une commande est payée : il lit le statut que
 * le serveur a relu chez Papi. `revenu` dit seulement que l'acheteuse est
 * passée par la page de paiement — on attend alors la confirmation au lieu
 * de lui reproposer de payer.
 */
import { ApiRequestFailed, Offline } from '@jp/identite';
import type { order, payment } from '@jp/contracts';
import { ariary, formatBare } from '@jp/money';

import type { LibellesCommande } from './libelles.js';

export type EtapePaiement =
  /** Rien à faire ici (brouillon, expédiée…) : pas de bloc. */
  | 'aucune'
  | 'aPayer'
  | 'lienOuvert'
  /** Lot P — la demande MVola est sur le téléphone : on attend la confirmation. */
  | 'confirmerTelephone'
  | 'enConfirmation'
  | 'refuse'
  | 'expire'
  | 'paye'
  | 'rembourse';

export function etapePaiement(
  o: Pick<order.Order, 'status'>,
  p: payment.PaymentView | null,
  revenu: boolean,
): EtapePaiement {
  if (o.status === 'cancelled') return p?.status === 'confirmed' ? 'rembourse' : 'aucune';
  if (o.status !== 'awaiting_payment') return o.status === 'paid' ? 'paye' : 'aucune';
  if (!p) return 'aPayer';
  if (p.status === 'confirmed') return 'enConfirmation';
  if (p.status === 'expired') return 'expire';
  if (p.status === 'failed' || p.status === 'refunded') return 'aPayer';
  // Une tentative vivante.
  if (p.message) return 'refuse';
  if (p.nextAction === 'confirm_on_phone') return 'confirmerTelephone';
  if (!p.paymentUrl) return 'expire';
  return revenu ? 'enConfirmation' : 'lienOuvert';
}

/** Le libellé du bouton, ou `null` quand il n'y a rien à appuyer. */
export function boutonPaiement(
  etape: EtapePaiement,
  totalAriary: number,
  l: LibellesCommande,
): string | null {
  switch (etape) {
    case 'aPayer':
      return l.payer.replace('{montant}', formatBare(ariary(totalAriary)));
    case 'lienOuvert':
    case 'enConfirmation':
    case 'refuse':
      return l.reprendrePaiement;
    case 'expire':
      return l.payerANouveau;
    default:
      return null;
  }
}

/** La phrase sous le bouton. */
export function phrasePaiement(
  etape: EtapePaiement,
  p: payment.PaymentView | null,
  l: LibellesCommande,
): string {
  switch (etape) {
    case 'enConfirmation':
      return l.enConfirmation;
    case 'confirmerTelephone':
      return l.confirmerTelephone;
    case 'refuse':
      return l.refuse.replace('{motif}', p?.message ?? '—');
    case 'expire':
      return l.lienExpire;
    case 'paye':
      return l.paiementRecu;
    case 'rembourse':
      return l.rembourse;
    default:
      return l.paiementPapi;
  }
}

/** Un refus du serveur, dit à l'acheteuse. */
export function erreurPaiement(e: unknown, l: LibellesCommande): string {
  if (e instanceof Offline) return l.horsLigne;
  const code = e instanceof ApiRequestFailed ? e.body?.code : undefined;
  if (code === 'PAIEMENT_INDISPONIBLE') return l.paiementIndisponible;
  if (code === 'RESERVATION_EXPIREE') return l.reservationExpiree;
  // Lot P — le serveur dit pourquoi, dans la langue de l'écran.
  if (
    (code === 'PAIEMENT_EN_COURS' || code === 'NUMERO_MVOLA_REFUSE') &&
    e instanceof ApiRequestFailed
  ) {
    return e.body?.message ?? l.erreur;
  }
  return l.erreur;
}

/**
 * Lot P — « Payer avec MVola » est proposé quand C4M est configuré et qu'il y
 * a quelque chose à payer (première fois, ou après une expiration).
 */
export function mvolaPropose(etape: EtapePaiement, c4mMvola: boolean): boolean {
  return c4mMvola && (etape === 'aPayer' || etape === 'expire');
}
