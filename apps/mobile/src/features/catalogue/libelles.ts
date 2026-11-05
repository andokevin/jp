/**
 * Les libellés du catalogue côté boutique — F1.1, design §6 ; F1.2, design §5 ;
 * F1.6, design §5 ; F1.7, design §4
 *
 * MG et FR seulement : ce sont les mots d'un écran, pas des messages du
 * serveur. ⚠ **Le malgache est proposé, non certifié** : il attend une
 * relecture par un locuteur.
 */
import { article } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

const GRILLE_MAX = article.GRID_MAX;

export interface LibellesArticle {
  readonly ouvrir: string;
  readonly ouvrirTitre: string;
  readonly ouvrirAide: string;
  readonly nomBoutique: string;
  readonly lienBoutique: string;
  readonly mesArticles: string;
  // ── F1.18 — état, mesures, photos (design §5) ──────────────────────────
  readonly etatArticle: string;
  readonly conditions: Readonly<Record<'new_with_tags' | 'excellent' | 'good' | 'fair', string>>;
  readonly etatAide: string;
  readonly mesures: string;
  readonly recommande: string;
  readonly points: Readonly<Record<'shoulders' | 'chest' | 'waist' | 'hips' | 'length', string>>;
  /** « Entre {min} et {max} cm » */
  readonly entre: string;
  readonly mesuresAide: string;
  readonly mesuresSansCategorie: string;
  readonly mesuresRetirees: string;
  readonly etatRetirer: string;
  readonly peuDePhotos: string;
  readonly achatFiche: string;
  readonly achatFicheNon: string;
  // ── F1.19 — « Mes ventes » ──────────────────────────────────────────────
  readonly mesVentes: string;
  /** « Hors direct : {p} % » */
  readonly horsDirect: string;
  readonly aucuneVente: string;
  readonly origines: Readonly<Record<'direct' | 'catalogue' | 'clip' | 'story' | 'event', string>>;
  /** « {n} commandes » */
  readonly commandes: string;
  /** « 1 commande » */
  readonly commandeUne: string;
  /** « {origine} : aucune commande » (lecteur d'écran). */
  readonly aucuneCommande: string;
  readonly ventesErreur: string;
  readonly total: string;
  /** F1.11 (RV-9) — un appui depuis l'écran boutique. */
  readonly voirVitrine: string;
  readonly partagerLien: string;
  readonly presentation: string;
  readonly presentationExemple: string;
  /** « {n}/500 » */
  readonly presentationCompteur: string;
  readonly presentationEnregistree: string;
  /** F5.9 (RD-2, RD-5) — le délai d'expédition annoncé. */
  readonly delai: string;
  readonly delaiAide: string;
  readonly delaiAucun: string;
  readonly delaiJours: string;
  readonly delaiAvertissement: string;
  readonly delaiMesure: string;
  readonly delaiEnregistre: string;
  /** Lot MVP 6 — « Mon argent ». */
  readonly argent: string;
  readonly argentDisponible: string;
  readonly argentDisponibleAide: string;
  readonly argentAttente: string;
  readonly argentAttenteAide: string;
  readonly argentVerse: string;
  readonly argentMouvements: string;
  readonly argentAucun: string;
  readonly mouvementsArgent: Readonly<Record<'sale' | 'cancellation' | 'payout' | 'other', string>>;
  readonly argentInfo: string;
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
  // ── F1.2 — la grille de variantes (design §5) ───────────────────────────
  readonly definirGrille: string;
  readonly tailles: string;
  readonly couleurs: string;
  readonly ajouter: string;
  readonly nouvelleTaille: string;
  readonly nouvelleCouleur: string;
  readonly tailleUnique: string;
  readonly toutA: (n: number) => string;
  readonly pieces: (n: number) => string;
  readonly resumeGrille: (variantes: number, pieces: number) => string;
  readonly reservees: (n: number) => string;
  readonly reserveesMin: (variante: string, n: number) => string;
  readonly tropDeVariantes: string;
  readonly valider: string;
  // ── F1.6 — l'écran « Stock » (design §5) ─────────────────────────────────
  readonly stock: string;
  readonly filtres: Readonly<Record<'all' | 'out' | 'low', string>>;
  readonly rupture: string;
  readonly bas: (n: number) => string;
  readonly enStockReserve: (stock: number, reserve: number) => string;
  readonly motifs: Readonly<Record<'reassort' | 'correction' | 'perte', string>>;
  readonly mouvements: Readonly<
    Record<'creation' | 'grille' | 'vente' | 'retour' | 'expiration', string>
  >;
  readonly seuil: string;
  readonly enregistrerSeuil: string;
  readonly historique: string;
  readonly plusAncien: string;
  readonly voirPlus: string;
  readonly aucuneVariante: string;
  readonly mois: readonly string[];
  // ── F1.7 — états et catégorie (design §4) ───────────────────────────────
  readonly categorie: string;
  readonly aChoisir: string;
  readonly mettreEnLigne: string;
  readonly masquer: string;
  readonly brouillonRetour: string;
  readonly pretPublier: string;
  readonly expEnLigne: string;
  readonly expEpuise: string;
  readonly expMasque: string;
  // ── V2-2 — promotion (F1.9), copie (F1.8), lot (F1.3) ───────────────────
  readonly promotion: string;
  readonly mettreEnPromo: string;
  readonly modifierPromo: string;
  readonly arreterPromo: string;
  readonly prixPromo: string;
  /** « Prix d'avant, barré : {prix} » */
  readonly prixAvant: string;
  readonly dureePromo: string;
  readonly jours: (n: number) => string;
  readonly lancerPromo: string;
  /** « −{p} % jusqu'au {date} » */
  readonly promoEnCours: string;
  /** « Remise : −{p} % » */
  readonly remiseVue: string;
  readonly promoProblemes: Readonly<
    Record<'pas_moins_cher' | 'remise_faible' | 'remise_forte', string>
  >;
  readonly prixParPromo: string;
  readonly dupliquer: string;
  readonly dupliquerAide: string;
  readonly lot: string;
  readonly lotAide: string;
  readonly lotChoisir: string;
  readonly lotPrix: string;
  readonly lotCreer: (n: number) => string;
  /** « Envoi des photos : {n} restantes » */
  readonly lotEnvoi: string;
  readonly lotEchecs: string;
  /** « {k} sur {n} complétés » */
  readonly lotProgression: string;
  readonly taille: string;
  readonly suivant: string;
  readonly passer: string;
  readonly terminer: string;
  readonly lotFini: string;
  /** Revue UX V2 — les titres des groupes de « Mes articles ». */
  readonly sectionGerer: string;
  readonly sectionVitrine: string;
  /** Revue UX V2 — l'état vide de « Mes articles » : ce qu'on fait ensuite. */
  readonly aucunArticleAide: string;
  /** Revue UX V2 — quitter « Créer en lot » avec des photos déjà choisies. */
  readonly lotQuitterTitre: string;
  readonly lotQuitterTexte: string;
  readonly lotQuitter: string;
  readonly lotRester: string;
}

const FR: LibellesArticle = {
  ouvrir: 'Ouvrir ma boutique',
  ouvrirTitre: 'Votre boutique',
  ouvrirAide: 'Le nom que verront vos clientes. Vous pourrez le changer plus tard.',
  nomBoutique: 'Nom de la boutique',
  lienBoutique: 'Votre lien',
  mesArticles: 'Mes articles',
  mesVentes: 'MES VENTES — 30 DERNIERS JOURS',
  horsDirect: 'Hors direct : {p} %',
  aucuneVente: 'Aucune vente sur les 30 derniers jours.',
  origines: {
    direct: 'Direct',
    catalogue: 'Catalogue',
    clip: 'Clip',
    story: 'Story',
    event: 'Événement',
  },
  commandes: '{n} commandes',
  commandeUne: '1 commande',
  aucuneCommande: '{origine} : aucune commande',
  ventesErreur: 'Ventes indisponibles pour l’instant.',
  total: 'Total',
  etatArticle: 'ÉTAT DE L’ARTICLE',
  conditions: {
    new_with_tags: 'Neuf avec étiquette',
    excellent: 'Très bon état',
    good: 'Bon état',
    fair: 'État correct',
  },
  etatAide: 'Soyez honnête : un défaut annoncé évite un litige.',
  mesures: 'MESURES RÉELLES',
  recommande: 'Recommandé',
  points: {
    shoulders: 'Épaules',
    chest: 'Tour de poitrine',
    waist: 'Tour de taille',
    hips: 'Tour de hanches',
    length: 'Longueur',
  },
  entre: 'Entre {min} et {max} cm',
  mesuresAide:
    'Mesurez les tours en entier (à plat, multipliez par 2). Des mesures justes évitent les retours.',
  mesuresSansCategorie: 'Choisissez d’abord une catégorie pour mesurer.',
  mesuresRetirees:
    'Certaines mesures ne s’appliquent pas à cette catégorie : elles seront retirées.',
  etatRetirer: 'Touchez à nouveau pour retirer',
  peuDePhotos: 'Les articles avec 3 photos ou plus se vendent mieux.',
  achatFiche: 'Achetable depuis la fiche, hors direct',
  achatFicheNon: 'Cet article ne s’achètera que pendant vos directs.',
  voirVitrine: 'Voir ma vitrine',
  partagerLien: 'Partager le lien',
  presentation: 'Présentation',
  presentationExemple: 'Robes wax cousues à Tana, livrées en 48 h.',
  presentationCompteur: '{n}/500',
  presentationEnregistree: 'Présentation enregistrée.',
  delai: 'Délai d’expédition',
  delaiAide: 'Combien de jours vous faut-il, après le paiement, pour expédier ?',
  delaiAucun: 'Aucun',
  delaiJours: '{n} j',
  delaiAvertissement: 'Annoncez un délai que vous tenez : un retard compte dans votre score.',
  delaiMesure: 'Votre délai mesuré : {n} j. C’est lui que voient les acheteuses.',
  delaiEnregistre: 'Délai enregistré.',
  argent: 'Mon argent',
  argentDisponible: 'À vous verser',
  argentDisponibleAide: 'Commandes reçues par l’acheteuse, sans signalement ouvert.',
  argentAttente: 'En attente',
  argentAttenteAide: 'Payées, pas encore reçues — ou avec un signalement ouvert.',
  argentVerse: 'Déjà versé',
  argentMouvements: 'Mouvements',
  argentAucun: 'Aucun mouvement pour l’instant.',
  mouvementsArgent: {
    sale: 'Vente',
    cancellation: 'Annulation',
    payout: 'Versement reçu',
    other: 'Autre',
  },
  argentInfo:
    'Les paiements arrivent chez JP, qui vous verse ce qui vous revient, commission déduite, sur votre mobile money.',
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
  definirGrille: 'Tailles et quantités',
  tailles: 'Tailles',
  couleurs: 'Couleurs',
  ajouter: 'Ajouter',
  nouvelleTaille: '38, 4 ans…',
  nouvelleCouleur: 'Bleu ciel…',
  tailleUnique: 'Taille unique',
  toutA: (n) => `Tout à ${n}`,
  pieces: (n) => (n > 1 ? `${n} pièces` : `${n} pièce`),
  resumeGrille: (v, p) =>
    `${v} ${v > 1 ? 'variantes' : 'variante'} · ${p} ${p > 1 ? 'pièces' : 'pièce'} au total`,
  reservees: (n) => `${n} rés.`,
  reserveesMin: (variante, n) =>
    `${variante} : ${n} ${n > 1 ? 'pièces réservées' : 'pièce réservée'}, pas moins.`,
  tropDeVariantes: `${GRILLE_MAX} variantes au plus.`,
  valider: 'Valider',
  stock: 'Stock',
  filtres: { all: 'Tout', out: 'En rupture', low: 'Sous le seuil' },
  rupture: 'Rupture',
  bas: (n) => `Bas (${n})`,
  enStockReserve: (s, r) =>
    r > 0 ? `${s} en stock · ${r} ${r > 1 ? 'réservées' : 'réservée'}` : `${s} en stock`,
  motifs: { reassort: 'Réassort', correction: 'Correction', perte: 'Perte' },
  mouvements: {
    creation: 'Création',
    grille: 'Grille',
    vente: 'Vente',
    retour: 'Retour',
    expiration: 'Réservation expirée',
  },
  seuil: 'M’alerter à',
  enregistrerSeuil: 'Enregistrer le seuil',
  historique: 'Historique',
  plusAncien: 'Plus ancien',
  voirPlus: 'Voir plus',
  aucuneVariante: 'Aucune variante ici.',
  categorie: 'Catégorie',
  aChoisir: 'À choisir',
  mettreEnLigne: 'Mettre en ligne',
  masquer: 'Masquer',
  brouillonRetour: 'Repasser en brouillon',
  pretPublier: 'Prêt à être mis en ligne.',
  expEnLigne: 'Visible dans votre vitrine.',
  expEpuise: 'En ligne, mais plus rien n’est disponible : réassortez dans Stock.',
  expMasque: 'Caché de votre vitrine ; les commandes en cours le voient encore.',
  promotion: 'Promotion',
  mettreEnPromo: 'Mettre en promotion',
  modifierPromo: 'Modifier la promotion',
  arreterPromo: 'Arrêter la promotion',
  prixPromo: 'Prix pendant la promotion',
  prixAvant: 'Prix d’avant, barré : {prix}',
  dureePromo: 'Durée',
  jours: (n) => (n === 1 ? '1 jour' : `${n} jours`),
  lancerPromo: 'Lancer la promotion',
  promoEnCours: '−{p} % jusqu’au {date}',
  remiseVue: 'Remise : −{p} %',
  promoProblemes: {
    pas_moins_cher: 'Le prix doit être plus bas que le prix d’avant.',
    remise_faible: 'Une remise de 5 % au moins, sinon elle ne se voit pas.',
    remise_forte: 'Plus de 90 % de remise : vérifiez le prix.',
  },
  prixParPromo: 'En promotion : le prix se change par la promotion.',
  dupliquer: 'Dupliquer',
  dupliquerAide: 'Une copie en brouillon, avec les photos et les tailles, quantités à zéro.',
  lot: 'Créer en lot',
  lotAide: 'Jusqu’à 30 photos : une photo, un article. Vous les complétez ensuite.',
  lotChoisir: 'Choisir les photos',
  lotPrix: 'Prix de départ, pour tous',
  lotCreer: (n) => (n === 1 ? 'Créer 1 brouillon' : `Créer ${n} brouillons`),
  lotEnvoi: 'Envoi des photos : {n} restantes',
  lotEchecs: 'Des photos ne sont pas parties : touchez-les pour réessayer.',
  lotProgression: '{k} sur {n} complétés',
  taille: 'Taille',
  suivant: 'Suivant',
  passer: 'Passer',
  terminer: 'Terminer',
  lotFini: 'Tout est complété. Les brouillons sont dans Mes articles.',
  sectionGerer: 'Gérer',
  sectionVitrine: 'Ma vitrine',
  aucunArticleAide:
    'Touchez « Nouvel article », ou photographiez un arrivage entier avec « Créer en lot ».',
  lotQuitterTitre: 'Quitter sans créer le lot ?',
  lotQuitterTexte: 'Les photos choisies et le prix de départ ne seront pas gardés.',
  lotQuitter: 'Quitter',
  lotRester: 'Rester',
  mois: [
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
};

const MG: LibellesArticle = {
  ouvrir: 'Hanokatra ny fivarotako',
  ouvrirTitre: 'Ny fivarotanao',
  ouvrirAide: 'Ny anarana ho hitan’ny mpanjifanao. Azonao ovaina any aoriana.',
  nomBoutique: 'Anaran’ny fivarotana',
  lienBoutique: 'Ny rohinao',
  mesArticles: 'Ny entako',
  mesVentes: 'NY VAROTRAKO — 30 ANDRO FARANY',
  horsDirect: 'Ivelan’ny mivantana : {p} %',
  aucuneVente: 'Tsy nisy varotra tao anatin’ny 30 andro.',
  origines: {
    direct: 'Mivantana',
    catalogue: 'Katalaogy',
    clip: 'Clip',
    story: 'Story',
    event: 'Hetsika',
  },
  commandes: 'Kaomandy {n}',
  commandeUne: 'Kaomandy 1',
  aucuneCommande: '{origine} : tsy misy kaomandy',
  ventesErreur: 'Tsy azo jerena aloha ny varotra.',
  total: 'Totaliny',
  etatArticle: 'TOETRAN’NY ENTANA',
  conditions: {
    new_with_tags: 'Vaovao misy marika',
    excellent: 'Tsara dia tsara',
    good: 'Tsara',
    fair: 'Antonony',
  },
  etatAide: 'Milaza marina : ny kilema voalaza dia misoroka fifanolanana.',
  mesures: 'REFY MARINA',
  recommande: 'Soso-kevitra',
  points: {
    shoulders: 'Soroka',
    chest: 'Refin’ny tratra',
    waist: 'Refin’ny andilana',
    hips: 'Refin’ny valahana',
    length: 'Halavany',
  },
  entre: 'Eo anelanelan’ny {min} sy {max} cm',
  mesuresAide:
    'Refeso manontolo ny manodidina (raha mivelatra, ampitomboy 2). Ny refy marina dia misoroka ny famerenana.',
  mesuresSansCategorie: 'Misafidiana karazana aloha vao mandrefy.',
  mesuresRetirees: 'Tsy mifanaraka amin’ity karazana ity ny refy sasany : hesorina izy ireo.',
  etatRetirer: 'Tsindrio indray raha hanala',
  peuDePhotos: 'Mora lafo kokoa ny entana misy sary 3 na mihoatra.',
  achatFiche: 'Azo vidina amin’ny pejiny, ivelan’ny mivantana',
  achatFicheNon: 'Mandritra ny mivantanao ihany no hivarotra ity.',
  voirVitrine: 'Jereo ny fivarotako',
  partagerLien: 'Zarao ny rohy',
  presentation: 'Fampahafantarana',
  presentationExemple: 'Akanjo wax zaitra eto Tana, tonga ao anatin’ny 48 ora.',
  presentationCompteur: '{n}/500',
  presentationEnregistree: 'Voatahiry ny fampahafantarana.',
  delai: 'Faharetan’ny fandefasana',
  delaiAide: 'Andro firy aorian’ny fandoavana vao alefanao ?',
  delaiAucun: 'Tsy misy',
  delaiJours: '{n} andro',
  delaiAvertissement: 'Ambarao izay tazominao : manisa amin’ny naotinao ny fahatarana.',
  delaiMesure: 'Ny faharetana voarefy : {n} andro. Izy no hitan’ny mpividy.',
  delaiEnregistre: 'Voatahiry.',
  argent: 'Ny volako',
  argentDisponible: 'Halefa aminao',
  argentDisponibleAide: 'Kaomandy voaray, tsy misy fitarainana misokatra.',
  argentAttente: 'Miandry',
  argentAttenteAide: 'Voaloa fa mbola tsy voaray — na misy fitarainana.',
  argentVerse: 'Efa nalefa',
  argentMouvements: 'Fivezivezena',
  argentAucun: 'Mbola tsy misy.',
  mouvementsArgent: {
    sale: 'Varotra',
    cancellation: 'Fanafoanana',
    payout: 'Vola voaray',
    other: 'Hafa',
  },
  argentInfo:
    'Any amin’i JP no tonga ny vola, ary alefany aminao amin’ny mobile money izay anao, afaka ny komisiona.',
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
  definirGrille: 'Habe sy isa',
  tailles: 'Habe',
  couleurs: 'Loko',
  ajouter: 'Ampio',
  nouvelleTaille: '38, 4 taona…',
  nouvelleCouleur: 'Manga mazava…',
  tailleUnique: 'Habe tokana',
  toutA: (n) => `Izy rehetra ${n}`,
  pieces: (n) => `${n} ny isa`,
  resumeGrille: (v, p) => `Karazany ${v} · ${p} ny totaliny`,
  reservees: (n) => `${n} voatokana`,
  reserveesMin: (variante, n) => `${variante} : ${n} voatokana, tsy latsaka.`,
  tropDeVariantes: `${GRILLE_MAX} karazany farafahabetsany.`,
  valider: 'Ekena',
  stock: 'Tahiry',
  filtres: { all: 'Rehetra', out: 'Lany', low: 'Ambany' },
  rupture: 'Lany',
  bas: (n) => `Ambany (${n})`,
  enStockReserve: (s, r) => (r > 0 ? `${s} misy · ${r} voatokana` : `${s} misy`),
  motifs: { reassort: 'Fampidirana', correction: 'Fanitsiana', perte: 'Very' },
  mouvements: {
    creation: 'Famoronana',
    grille: 'Habe sy isa',
    vente: 'Varotra',
    retour: 'Naverina',
    expiration: 'Tapitra ny fitanana',
  },
  seuil: 'Ampahafantaro ahy rehefa',
  enregistrerSeuil: 'Tehirizo ny fetra',
  historique: 'Tantara',
  plusAncien: 'Taloha kokoa',
  voirPlus: 'Hijery bebe kokoa',
  aucuneVariante: 'Tsy misy karazany eto.',
  categorie: 'Sokajy',
  aChoisir: 'Mbola hofidiana',
  mettreEnLigne: 'Asehoy',
  masquer: 'Afeno',
  brouillonRetour: 'Avereno ho drafitra',
  pretPublier: 'Vonona haseho.',
  expEnLigne: 'Hita ao amin’ny fivarotanao.',
  expEpuise: 'Aseho, fa tsy misy intsony : ampio ao amin’ny Tahiry.',
  expMasque: 'Miafina ; mbola hitan’ny baiko efa natao.',
  promotion: 'Fihenam-bidy',
  mettreEnPromo: 'Atao fihenam-bidy',
  modifierPromo: 'Ovay ny fihenam-bidy',
  arreterPromo: 'Ajanony ny fihenam-bidy',
  prixPromo: 'Vidiny mandritra ny fihenam-bidy',
  prixAvant: 'Vidiny teo aloha, voatsipika : {prix}',
  dureePromo: 'Faharetany',
  jours: (n) => `${n} andro`,
  lancerPromo: 'Atombohy ny fihenam-bidy',
  promoEnCours: '−{p} % hatramin’ny {date}',
  remiseVue: 'Fihenany : −{p} %',
  promoProblemes: {
    pas_moins_cher: 'Tokony ho ambany noho ny vidiny teo aloha ny vidiny.',
    remise_faible: 'Farafahakeliny 5 % ny fihenany, raha tsy izany tsy hita.',
    remise_forte: 'Mihoatra ny 90 % ny fihenany : hamarino ny vidiny.',
  },
  prixParPromo: 'Fihenam-bidy : ny fihenam-bidy no anovana ny vidiny.',
  dupliquer: 'Adikao',
  dupliquerAide: 'Dika mitovy ho drafitra, misy sary sy habe, aotra ny isany.',
  lot: 'Mamorona maromaro',
  lotAide: 'Sary 30 farafahabetsany : sary iray, entana iray. Fenoinao avy eo.',
  lotChoisir: 'Fidio ny sary',
  lotPrix: 'Vidiny fanombohana, ho an’ny rehetra',
  lotCreer: (n) => `Mamorona drafitra ${n}`,
  lotEnvoi: 'Mandefa sary : {n} sisa',
  lotEchecs: 'Misy sary tsy lasa : tsindrio raha hamerina.',
  lotProgression: '{k} amin’ny {n} vita',
  taille: 'Habe',
  suivant: 'Manaraka',
  passer: 'Dingano',
  terminer: 'Vita',
  lotFini: 'Vita daholo. Ao amin’ny « Ny entako » ireo drafitra.',
  sectionGerer: 'Fitantanana',
  sectionVitrine: 'Ny fivarotako',
  aucunArticleAide:
    'Tsindrio « Entana vaovao », na alao sary indray mandeha ny entana tonga miaraka amin’ny « Mamorona maromaro ».',
  lotQuitterTitre: 'Hiala nefa tsy mamorona ?',
  lotQuitterTexte: 'Tsy ho voatahiry ireo sary nofidina sy ny vidiny fanombohana.',
  lotQuitter: 'Hiala',
  lotRester: 'Hijanona',
  mois: ['Jan', 'Feb', 'Mar', 'Apr', 'Mey', 'Jon', 'Jol', 'Aog', 'Sep', 'Okt', 'Nov', 'Des'],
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
