/**
 * Lot MVP 3 — la microcopie de la boîte de notifications.
 * Malagasy à relire par l'équipe.
 */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesNotifications {
  readonly titre: string;
  readonly entree: string;
  /** « Notifications ({n}) » */
  readonly entreeCompte: string;
  readonly vide: string;
  readonly toutLire: string;
  readonly nonLue: string;
  readonly aLInstant: string;
  /** « il y a {n} min » */
  readonly ilYaMin: string;
  /** « il y a {n} h » */
  readonly ilYaH: string;
  readonly hier: string;
  readonly moisCourts: readonly string[];
  readonly erreur: string;
  readonly horsLigne: string;
  readonly reessayer: string;
}

export const LIBELLES_NOTIFICATIONS: Readonly<Record<ScreenLanguage, LibellesNotifications>> = {
  fr: {
    titre: 'Notifications',
    entree: 'Notifications',
    entreeCompte: 'Notifications ({n})',
    vide: 'Rien de nouveau pour l’instant.',
    toutLire: 'Tout marquer comme lu',
    nonLue: 'non lue',
    aLInstant: 'à l’instant',
    ilYaMin: 'il y a {n} min',
    ilYaH: 'il y a {n} h',
    hier: 'hier',
    moisCourts: [
      'janv.',
      'févr.',
      'mars',
      'avr.',
      'mai',
      'juin',
      'juil.',
      'août',
      'sept.',
      'oct.',
      'nov.',
      'déc.',
    ],
    erreur: 'Une erreur est survenue.',
    horsLigne: 'Pas de connexion.',
    reessayer: 'Réessayer',
  },
  mg: {
    titre: 'Fampahafantarana',
    entree: 'Fampahafantarana',
    entreeCompte: 'Fampahafantarana ({n})',
    vide: 'Mbola tsy misy vaovao.',
    toutLire: 'Vakiana daholo',
    nonLue: 'tsy voavaky',
    aLInstant: 'izao',
    ilYaMin: '{n} min lasa izay',
    ilYaH: '{n} ora lasa izay',
    hier: 'omaly',
    moisCourts: [
      'jan.',
      'feb.',
      'mar.',
      'apr.',
      'mey',
      'jona',
      'jol.',
      'aog.',
      'sep.',
      'okt.',
      'nov.',
      'des.',
    ],
    erreur: 'Nisy olana.',
    horsLigne: 'Tsy misy tambajotra.',
    reessayer: 'Andramo indray',
  },
};
