/** V2-7 — les mots de « Prévenez-moi ». ⚠ Le malgache attend une relecture. */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesAlertes {
  /** « Taille S épuisée » */
  readonly epuisee: (variante: string) => string;
  readonly aide: string;
  readonly ordre: string;
  readonly mePrevenir: string;
  /** « Vous êtes la 3ᵉ sur la liste » */
  readonly rang: (n: number) => string;
  readonly revenue: string;
  readonly nePlusPrevenir: string;
  readonly connexion: string;
  readonly prendre: string;
  readonly fermer: string;
  readonly erreur: string;
  readonly epuiseeA11y: string;
  // ── « Mes alertes » ───────────────────────────────────────────────────
  readonly mesAlertes: string;
  readonly aucune: string;
  readonly aucuneAide: string;
  readonly enAttente: string;
  readonly disponible: string;
  readonly repartie: string;
  readonly chargement: string;
  readonly horsLigne: string;
  readonly reessayer: string;
}

export const LIBELLES_ALERTES: Readonly<Record<ScreenLanguage, LibellesAlertes>> = {
  fr: {
    epuisee: (v) => `${v} : épuisée`,
    aide: 'Nous vous prévenons dès qu’elle revient.',
    ordre:
      'Premier arrivé, premier servi : les pièces revenues sont proposées dans l’ordre des demandes.',
    mePrevenir: 'Me prévenir',
    rang: (n) =>
      n === 1 ? 'Vous êtes la première sur la liste.' : `Vous êtes la ${n}ᵉ sur la liste.`,
    revenue: 'Elle est revenue : réservez vite, avant les suivantes.',
    nePlusPrevenir: 'Ne plus me prévenir',
    connexion: 'Connectez-vous pour être prévenue.',
    prendre: 'Voir la fiche',
    fermer: 'Fermer',
    erreur: 'L’alerte n’a pas pu être enregistrée. Réessayez.',
    epuiseeA11y: 'épuisée — toucher pour être prévenue au retour',
    mesAlertes: 'Mes alertes de retour',
    aucune: 'Aucune alerte.',
    aucuneAide: 'Sur une taille épuisée, touchez-la : vous serez prévenue à son retour.',
    enAttente: 'En attente',
    disponible: 'Revenue — disponible',
    repartie: 'Revenue, puis repartie',
    chargement: 'Chargement…',
    horsLigne: 'Pas de connexion.',
    reessayer: 'Réessayer',
  },
  mg: {
    epuisee: (v) => `${v} : lany`,
    aide: 'Hampahafantarinay anao raha vao miverina izy.',
    ordre:
      'Izay tonga voalohany no mahazo : arakaraka ny filaharan’ny fangatahana no anolorana azy.',
    mePrevenir: 'Ampahafantaro aho',
    rang: (n) => `Laharana faha-${n} ianao.`,
    revenue: 'Tafaverina izy : mandehana haingana.',
    nePlusPrevenir: 'Aza ampahafantarina intsony',
    connexion: 'Midira raha hampahafantarina.',
    prendre: 'Jereo ny entana',
    fermer: 'Hidio',
    erreur: 'Tsy voatahiry ny fampahafantarana. Andramo indray.',
    epuiseeA11y: 'lany — tsindrio raha hampahafantarina rehefa miverina',
    mesAlertes: 'Ireo andrasako hiverina',
    aucune: 'Tsy misy.',
    aucuneAide: 'Tsindrio ny habe lany : hampahafantarina ianao rehefa miverina.',
    enAttente: 'Miandry',
    disponible: 'Tafaverina — misy',
    repartie: 'Tafaverina, dia lany indray',
    chargement: 'Mampiditra…',
    horsLigne: 'Tsy misy fifandraisana.',
    reessayer: 'Andramo indray',
  },
};
