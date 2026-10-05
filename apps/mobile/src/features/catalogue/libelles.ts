/**
 * Les libellés du catalogue côté boutique — F1.1, design §6
 *
 * MG et FR seulement : ce sont les mots d'un écran, pas des messages du
 * serveur. ⚠ **Le malgache est proposé, non certifié** : il attend une
 * relecture par un locuteur.
 */
import type { article } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesArticle {
  readonly ouvrir: string;
  readonly ouvrirTitre: string;
  readonly ouvrirAide: string;
  readonly nomBoutique: string;
  readonly lienBoutique: string;
  readonly mesArticles: string;
  readonly nouvel: string;
  readonly express: string;
  readonly aucunArticle: string;
  readonly photos: string;
  readonly ajouterPhoto: string;
  readonly principale: string;
  readonly mettreEnPremier: string;
  readonly retirer: string;
  readonly annuler: string;
  readonly renvoyer: string;
  readonly nom: string;
  readonly prix: string;
  readonly quantite: string;
  readonly enStock: (n: number) => string;
  readonly univers: string;
  readonly description: string;
  readonly marque: string;
  readonly matiere: string;
  readonly facultatif: string;
  readonly enregistrer: string;
  readonly enregistrement: string;
  readonly mettreEcran: string;
  readonly apresDirect: string;
  readonly brouillon: string;
  readonly enLigne: string;
  readonly masque: string;
  readonly epuise: string;
  readonly ilManque: string;
  readonly manque: Readonly<Record<article.MissingField, string>>;
  readonly chargement: string;
  readonly reessayer: string;
  readonly horsLigne: string;
  readonly erreurInconnue: string;
  readonly photoRefusee: string;
}

const FR: LibellesArticle = {
  ouvrir: 'Ouvrir ma boutique',
  ouvrirTitre: 'Votre boutique',
  ouvrirAide: 'Le nom que verront vos clientes. Vous pourrez le changer plus tard.',
  nomBoutique: 'Nom de la boutique',
  lienBoutique: 'Votre lien',
  mesArticles: 'Mes articles',
  nouvel: 'Nouvel article',
  express: 'Création express',
  aucunArticle: 'Vous n’avez encore aucun article.',
  photos: 'Photos',
  ajouterPhoto: 'Photo',
  principale: 'Principale',
  mettreEnPremier: 'Mettre en premier',
  retirer: 'Retirer',
  annuler: 'Annuler',
  renvoyer: 'Renvoyer la photo',
  nom: 'Nom',
  prix: 'Prix',
  quantite: 'Quantité',
  enStock: (n) => `${n} en stock`,
  univers: 'Univers',
  description: 'Description',
  marque: 'Marque',
  matiere: 'Matière',
  facultatif: 'facultatif',
  enregistrer: 'Enregistrer',
  enregistrement: 'Enregistrement…',
  mettreEcran: 'Mettre à l’écran',
  apresDirect: 'Vous compléterez la fiche après le direct.',
  brouillon: 'Brouillon',
  enLigne: 'En ligne',
  masque: 'Masqué',
  epuise: 'Épuisé',
  ilManque: 'Pour mettre en ligne, il manque :',
  manque: { photo: 'une photo', name: 'un nom', price: 'un prix', category: 'une catégorie' },
  chargement: 'Chargement…',
  reessayer: 'Réessayer',
  horsLigne: 'Hors connexion : l’envoi attendra le réseau.',
  erreurInconnue: 'L’envoi a échoué. Réessayez.',
  photoRefusee: 'Cette photo n’a pas pu être lue.',
};

const MG: LibellesArticle = {
  ouvrir: 'Hanokatra ny fivarotako',
  ouvrirTitre: 'Ny fivarotanao',
  ouvrirAide: 'Ny anarana ho hitan’ny mpanjifanao. Azonao ovaina any aoriana.',
  nomBoutique: 'Anaran’ny fivarotana',
  lienBoutique: 'Ny rohinao',
  mesArticles: 'Ny entako',
  nouvel: 'Entana vaovao',
  express: 'Famoronana haingana',
  aucunArticle: 'Mbola tsy manana entana ianao.',
  photos: 'Sary',
  ajouterPhoto: 'Sary',
  principale: 'Voalohany',
  mettreEnPremier: 'Ataovy voalohany',
  retirer: 'Esory',
  annuler: 'Aoka ihany',
  renvoyer: 'Alefaso indray ny sary',
  nom: 'Anarana',
  prix: 'Vidiny',
  quantite: 'Isa',
  enStock: (n) => `${n} misy`,
  univers: 'Sehatra',
  description: 'Fanazavana',
  marque: 'Marika',
  matiere: 'Fitaovana',
  facultatif: 'tsy voatery',
  enregistrer: 'Tehirizina',
  enregistrement: 'Mitahiry…',
  mettreEcran: 'Asehoy',
  apresDirect: 'Ho fenoinao aorian’ny fampitana mivantana ny antsipiriany.',
  brouillon: 'Drafitra',
  enLigne: 'Aseho',
  masque: 'Miafina',
  epuise: 'Lany',
  ilManque: 'Mbola tsy ampy mba haseho :',
  manque: { photo: 'sary', name: 'anarana', price: 'vidiny', category: 'sokajy' },
  chargement: 'Mampiditra…',
  reessayer: 'Andramo indray',
  horsLigne: 'Tsy misy tambajotra : hiandry ny tambajotra ny fandefasana.',
  erreurInconnue: 'Tsy tafita ny fandefasana. Andramo indray.',
  photoRefusee: 'Tsy voavaky io sary io.',
};

export const LIBELLES_ARTICLE: Readonly<Record<ScreenLanguage, LibellesArticle>> = {
  fr: FR,
  mg: MG,
};

/** RA-2 — « Pour mettre en ligne, il manque : une photo, un prix. » ; `null` si rien ne manque. */
export function phrasePourPublier(
  l: LibellesArticle,
  manque: readonly article.MissingField[],
): string | null {
  if (manque.length === 0) return null;
  return `${l.ilManque} ${manque.map((m) => l.manque[m]).join(', ')}.`;
}

/** Le libellé d'un état d'article, pour la pastille de la liste. */
export function libelleEtat(l: LibellesArticle, etat: article.ArticleStatus): string {
  return { draft: l.brouillon, online: l.enLigne, hidden: l.masque, sold_out: l.epuise }[etat];
}
