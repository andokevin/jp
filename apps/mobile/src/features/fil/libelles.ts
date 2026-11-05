/** V2-5 — les mots du fil. ⚠ Le malgache attend une relecture par un locuteur. */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesFil {
  readonly titre: string;
  readonly entree: string;
  readonly entreeAide: string;
  /** « {n} nouveautés chez {boutique} » */
  readonly nouveautes: (n: number, boutique: string) => string;
  readonly promoChez: string;
  readonly enDirect: string;
  readonly aVenir: string;
  readonly aujourdhui: string;
  readonly hier: string;
  readonly voirTout: string;
  readonly vide: string;
  readonly videAide: string;
  readonly suggestions: string;
  readonly suggestionsAide: string;
  readonly mesAbonnements: string;
  readonly chargement: string;
  readonly erreur: string;
  readonly horsLigne: string;
  readonly reessayer: string;
  readonly mois: readonly string[];
}

const MOIS_FR = [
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
];

export const LIBELLES_FIL: Readonly<Record<ScreenLanguage, LibellesFil>> = {
  fr: {
    titre: 'Mes boutiques',
    entree: 'Mes boutiques suivies',
    entreeAide: 'Leurs nouveautés, promotions et directs',
    nouveautes: (n, b) => (n === 1 ? `1 nouveauté chez ${b}` : `${n} nouveautés chez ${b}`),
    promoChez: 'Promotion chez {boutique}',
    enDirect: 'EN DIRECT',
    aVenir: 'Direct prévu',
    aujourdhui: 'aujourd’hui',
    hier: 'hier',
    voirTout: 'Voir la boutique',
    vide: 'Rien de neuf cette semaine chez vos boutiques.',
    videAide: 'Suivez des boutiques depuis leur vitrine : leurs nouveautés arriveront ici.',
    suggestions: 'Suggestions pour vous',
    suggestionsAide: 'Des boutiques que vous ne suivez pas encore.',
    mesAbonnements: 'Gérer mes abonnements',
    chargement: 'Chargement…',
    erreur: 'Le fil n’a pas pu être lu.',
    horsLigne: 'Pas de connexion.',
    reessayer: 'Réessayer',
    mois: MOIS_FR,
  },
  mg: {
    titre: 'Ireo fivarotako',
    entree: 'Ireo fivarotana arahiko',
    entreeAide: 'Ny vaovaony, fihenam-bidy ary mivantana',
    nouveautes: (n, b) => `Vaovao ${n} ao amin’i ${b}`,
    promoChez: 'Fihenam-bidy : {boutique}',
    enDirect: 'MIVANTANA',
    aVenir: 'Mivantana ho avy',
    aujourdhui: 'androany',
    hier: 'omaly',
    voirTout: 'Jereo ny fivarotana',
    vide: 'Tsy misy vaovao tamin’ity herinandro ity.',
    videAide: 'Araho ireo fivarotana : ho tonga eto ny vaovaony.',
    suggestions: 'Soso-kevitra ho anao',
    suggestionsAide: 'Fivarotana mbola tsy arahinao.',
    mesAbonnements: 'Hitantana ireo arahiko',
    chargement: 'Mampiditra…',
    erreur: 'Tsy voavaky ny lisitra.',
    horsLigne: 'Tsy misy fifandraisana.',
    reessayer: 'Andramo indray',
    mois: ['Jan', 'Feb', 'Mar', 'Apr', 'Mey', 'Jon', 'Jol', 'Aog', 'Sep', 'Okt', 'Nov', 'Des'],
  },
};
