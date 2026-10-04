/**
 * Les libellés du profil acheteur — F0.5, repris du design
 * *(docs/design/F0.5-profil.md §6)*
 *
 * **MG et FR seulement**, comme `labels.ts` et `ACCOUNT_LABELS` : ce sont les
 * mots d'un écran, pas des messages du serveur.
 *
 * ⚠ **Le malgache est proposé, non certifié** : il attend une relecture par un
 * locuteur, en particulier les noms de silhouettes, de styles et de couleurs.
 *
 * Variables : `{min}`, `{max}` (montants déjà formatés par `@jp/money`) —
 * remplies par `fill` de `verification-labels.ts`.
 */
import type { profile } from '@jp/contracts';
import type { ScreenLanguage } from './labels.js';

export interface ProfileLabels {
  readonly profileTitle: string;
  readonly profilePrivate: string;
  readonly profileEmpty: string;
  readonly sectionSizes: string;
  readonly sizeTop: string;
  readonly sizeBottom: string;
  readonly sizeShoes: string;
  readonly sectionMeasures: string;
  readonly measuresHelp: string;
  readonly measureChest: string;
  readonly measureWaist: string;
  readonly measureHips: string;
  readonly measureError: string;
  readonly sectionMorphology: string;
  readonly morphologies: Readonly<Record<profile.Morphology, string>>;
  readonly sectionBudget: string;
  readonly budgetBelow: string;
  readonly budgetBetween: string;
  readonly budgetAbove: string;
  readonly budgetCustom: string;
  readonly sectionStyles: string;
  readonly styles: Readonly<Record<profile.Style, string>>;
  readonly sectionColors: string;
  readonly colorsMax: string;
  readonly colors: Readonly<Record<profile.Color, string>>;
  readonly save: string;
  readonly saved: string;
  readonly offlineSave: string;
  readonly loadError: string;
  readonly saveError: string;
  readonly invalidSection: string;
  readonly retry: string;
  readonly leaveTitle: string;
  readonly leave: string;
  readonly stay: string;
}

const FR: ProfileLabels = {
  profileTitle: 'Mon profil',
  profilePrivate: 'Ces informations restent privées.',
  profileEmpty: 'Rien n’est obligatoire. Chaque réponse rend votre fil plus juste.',
  sectionSizes: 'Mes tailles',
  sizeTop: 'Haut',
  sizeBottom: 'Bas',
  sizeShoes: 'Chaussures',
  sectionMeasures: 'Mes mesures',
  measuresHelp:
    'Mesurées sur vous, sans vêtement épais. Elles servent à comparer avec les mesures d’un article.',
  measureChest: 'Poitrine',
  measureWaist: 'Taille',
  measureHips: 'Hanches',
  measureError: 'Entre 40 et 200 cm',
  sectionMorphology: 'Ma silhouette',
  morphologies: {
    hourglass: 'Sablier',
    pear: 'Poire',
    inverted_triangle: 'Triangle inversé',
    rectangle: 'Rectangle',
    round: 'Ronde',
  },
  sectionBudget: 'Mon budget par pièce',
  budgetBelow: 'Moins de {max}',
  budgetBetween: '{min} à {max}',
  budgetAbove: 'Plus de {min}',
  budgetCustom: 'Personnalisé : {min} à {max}',
  sectionStyles: 'Mes styles',
  styles: {
    classique: 'Classique',
    moderne: 'Moderne',
    wax: 'Wax',
    sport: 'Sport',
    soiree: 'Soirée',
    traditionnel: 'Traditionnel',
  },
  sectionColors: 'Mes couleurs',
  colorsMax: '5 couleurs au plus',
  colors: {
    noir: 'noir',
    blanc: 'blanc',
    gris: 'gris',
    beige: 'beige',
    marron: 'marron',
    rouge: 'rouge',
    rose: 'rose',
    orange: 'orange',
    jaune: 'jaune',
    vert: 'vert',
    bleu: 'bleu',
    violet: 'violet',
  },
  save: 'Enregistrer',
  saved: 'Profil enregistré',
  offlineSave: 'Hors connexion : l’enregistrement attendra le réseau.',
  loadError: 'Impossible d’afficher votre profil.',
  saveError: 'L’enregistrement a échoué. Réessayez.',
  invalidSection: 'Une réponse de cette section est à corriger.',
  retry: 'Réessayer',
  leaveTitle: 'Quitter sans enregistrer ?',
  leave: 'Quitter',
  stay: 'Rester',
};

const MG: ProfileLabels = {
  profileTitle: 'Ny momba ahy',
  profilePrivate: 'Tsy hitan’olon-kafa ireo.',
  profileEmpty:
    'Tsy misy tsy maintsy fenoina. Mahatonga ny lahatsoratra ho mifanaraka aminao kokoa ny valiny tsirairay.',
  sectionSizes: 'Ny haben’akanjoko',
  sizeTop: 'Ambony',
  sizeBottom: 'Ambany',
  sizeShoes: 'Kiraro',
  sectionMeasures: 'Ny refiko',
  measuresHelp:
    'Refesina aminao, tsy misy akanjo matevina. Ampitahaina amin’ny refin’ny akanjo iray izy ireo.',
  measureChest: 'Tratra',
  measureWaist: 'Andilana',
  measureHips: 'Valahana',
  measureError: 'Eo anelanelan’ny 40 sy 200 cm',
  sectionMorphology: 'Ny endriky ny vatako',
  morphologies: {
    hourglass: 'Toy ny X',
    pear: 'Toy ny A',
    inverted_triangle: 'Toy ny V',
    rectangle: 'Toy ny H',
    round: 'Boribory',
  },
  sectionBudget: 'Ny teti-bolako isaky ny akanjo',
  budgetBelow: 'Latsaky ny {max}',
  budgetBetween: '{min} hatramin’ny {max}',
  budgetAbove: 'Mihoatra ny {min}',
  budgetCustom: 'Manokana : {min} hatramin’ny {max}',
  sectionStyles: 'Ny fomba fitafiako',
  styles: {
    classique: 'Klasika',
    moderne: 'Maoderina',
    wax: 'Wax',
    sport: 'Fanatanjahantena',
    soiree: 'Hariva',
    traditionnel: 'Nentim-paharazana',
  },
  sectionColors: 'Ny loko tiako',
  colorsMax: 'Loko 5 farafahabetsany',
  colors: {
    noir: 'mainty',
    blanc: 'fotsy',
    gris: 'volondavenona',
    beige: 'beige',
    marron: 'volontany',
    rouge: 'mena',
    rose: 'mavokely',
    orange: 'volomboasary',
    jaune: 'mavo',
    vert: 'maitso',
    bleu: 'manga',
    violet: 'volomparasy',
  },
  save: 'Tehirizina',
  saved: 'Voatahiry ny momba anao',
  offlineSave: 'Tsy misy tambajotra : hiandry ny tambajotra ny fitahirizana.',
  loadError: 'Tsy azo aseho ny momba anao.',
  saveError: 'Tsy tafita ny fitahirizana. Andramo indray.',
  invalidSection: 'Misy valiny tokony ahitsy amin’ity fizarana ity.',
  retry: 'Andramo indray',
  leaveTitle: 'Hiala tsy mitahiry ?',
  leave: 'Hiala',
  stay: 'Hijanona',
};

export const PROFILE_LABELS: Readonly<Record<ScreenLanguage, ProfileLabels>> = { fr: FR, mg: MG };
