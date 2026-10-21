/**
 * Le prestataire de paiement, vu du module — F4.1 (D1)
 *
 * **Deux appels, et rien d'autre** : créer un lien de paiement, relire un
 * lien par notre référence. Le service ne parle qu'à cette interface : c'est
 * ce qui le rend testable avec un faux, et ce qui borne un changement de
 * prestataire (GoalPay, opérateur direct — F4.15) à un fichier.
 */

export interface DemandeLien {
  /** Notre référence (« JP-1042-1 ») : unique par tentative, idempotente chez Papi. */
  readonly reference: string;
  /** Entier en ariary (Papi : minimum 300). */
  readonly montant: number;
  readonly client: string;
  /** 255 caractères au plus. */
  readonly description: string;
  readonly urlSucces: string;
  readonly urlEchec: string;
  readonly urlNotification: string;
  /** En heures, entier > 0. */
  readonly dureeHeures: number;
  readonly modeTest: boolean;
}

export interface Lien {
  /** La page de paiement : un droit au porteur, jamais journalisé. */
  readonly url: string;
  /** Rendu par Papi ; comparé à celui de chaque notification. */
  readonly jetonNotification: string;
  readonly expireLe: Date;
}

export const STATUTS_LIEN = ['ACTIVE', 'EXPIRED', 'PAID', 'DISABLED'] as const;
export type StatutLien = (typeof STATUTS_LIEN)[number];
export const STATUTS_TENTATIVE = ['SUCCESS', 'PENDING', 'FAILED'] as const;
export type StatutTentative = (typeof STATUTS_TENTATIVE)[number];

/** Ce que la relecture dit d'un lien — **la seule source qui fait foi** (D3). */
export interface EtatLien {
  readonly lien: StatutLien;
  /** `null` tant que personne n'a tenté de payer. */
  readonly tentative: StatutTentative | null;
  /** `MVOLA`, `ORANGE_MONEY`, `AIRTEL_MONEY`, `BRED` — ou `null`. */
  readonly methode: string | null;
  readonly montant: number;
  /** La référence de Papi pour la tentative (UUID), ou `null`. */
  readonly referencePrestataire: string | null;
  readonly jetonNotification: string;
  /** Le motif d'un refus, lisible. */
  readonly message: string | null;
}

export interface PrestatairePaiement {
  creerLien(demande: DemandeLien): Promise<Lien>;
  /** `null` : aucun lien sous cette référence (404 chez Papi). */
  relire(reference: string): Promise<EtatLien | null>;
}

/** Le prestataire ne répond pas, ou par une erreur 5xx / inattendue : réessayer plus tard. */
export class PrestataireIndisponible extends Error {
  override readonly name = 'PrestataireIndisponible';
  constructor(readonly statutHttp: number | null) {
    super(
      `prestataire de paiement indisponible${statutHttp === null ? '' : ` (HTTP ${statutHttp})`}`,
    );
  }
}

/**
 * 409 `PAYMENT_LINK_CONFLICT` : un lien actif existe sous cette référence
 * avec un autre montant. Ne devrait jamais arriver — une référence par
 * tentative, montant figé — ; c'est un défaut, pas un cas métier.
 */
export class LienEnConflit extends Error {
  override readonly name = 'LienEnConflit';
  constructor(readonly reference: string) {
    super(`un lien actif existe déjà pour ${reference} avec un autre montant`);
  }
}
