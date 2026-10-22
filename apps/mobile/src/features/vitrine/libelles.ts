/** F1.11 — la microcopie de la vitrine. Source : `docs/design/F1.11-vitrine.md` §6. */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesVitrine {
  readonly onglets: {
    readonly articles: string;
    readonly directs: string;
    readonly avis: string;
    readonly apropos: string;
  };
  /** « {n} avis » */
  readonly avis: string;
  readonly aucunAvis: string;
  readonly abonnes: string;
  readonly expedition: string;
  /** « {n} jours » */
  readonly jours: string;
  readonly jour: string;
  readonly nouvelle: string;
  readonly ventesSuspendues: string;
  readonly epuise: string;
  readonly videArticles: string;
  /** « {boutique} prépare sa collection. » */
  readonly videArticlesCorps: string;
  readonly videDirects: string;
  readonly aVenir: string;
  readonly replays: string;
  readonly enDirect: string;
  readonly videAvis: string;
  readonly acheteuseJp: string;
  readonly reponseBoutique: string;
  /** « Sur JP depuis {mois} » */
  readonly depuis: string;
  /** « {n} ventes honorées » */
  readonly ventesHonorees: string;
  readonly sansPresentation: string;
  readonly plusPropose: string;
  readonly introuvableBoutique: string;
  readonly introuvableArticle: string;
  readonly erreur: string;
  readonly horsLigne: string;
  readonly pasDeConnexion: string;
  readonly reessayer: string;
  readonly voirVitrine: string;
  readonly partager: string;
  readonly presentation: string;
  readonly enregistrer: string;
  readonly variantes: string;
  /** « {variante}, épuisée » (lecteur d'écran). */
  readonly varianteEpuisee: string;
  readonly retour: string;
  readonly chargement: string;
  /** « {n} sur 5 » (lecteur d'écran, note d'un avis ou moyenne). */
  readonly surCinq: string;
  /** « Photo {i} sur {n} » */
  readonly photo: string;
  /** « Voir la boutique {boutique} » */
  readonly voirBoutique: string;
  readonly suiteEchouee: string;
  readonly mois: readonly string[];
}

export const LIBELLES_VITRINE: Readonly<Record<ScreenLanguage, LibellesVitrine>> = {
  fr: {
    onglets: { articles: 'Articles', directs: 'Directs', avis: 'Avis', apropos: 'À propos' },
    avis: '{n} avis',
    aucunAvis: 'Aucun avis',
    abonnes: 'abonnés',
    expedition: 'd’expédition',
    jours: '{n} jours',
    jour: '1 jour',
    nouvelle: 'Nouvelle boutique',
    ventesSuspendues: 'Ventes suspendues pour le moment',
    epuise: 'Épuisé',
    videArticles: 'Pas encore d’article en ligne',
    videArticlesCorps: '{boutique} prépare sa collection.',
    videDirects: 'Aucun direct pour l’instant',
    aVenir: 'À venir',
    replays: 'Replays',
    enDirect: 'En direct',
    videAvis: 'Aucun avis pour l’instant',
    acheteuseJp: 'Acheteuse JP',
    reponseBoutique: 'Réponse de la boutique',
    depuis: 'Sur JP depuis {mois}',
    ventesHonorees: '{n} ventes honorées',
    sansPresentation: 'Cette boutique ne s’est pas encore présentée.',
    plusPropose: 'Cet article n’est plus proposé.',
    introuvableBoutique: 'Cette boutique n’existe plus.',
    introuvableArticle: 'Cet article n’existe plus.',
    erreur: 'Impossible d’afficher la boutique',
    horsLigne: 'Hors ligne — affichage de la dernière visite',
    pasDeConnexion: 'Pas de connexion',
    reessayer: 'Réessayer',
    voirVitrine: 'Voir ma vitrine',
    partager: 'Partager le lien',
    presentation: 'Présentation',
    enregistrer: 'Enregistrer',
    variantes: 'TAILLE / COULEUR',
    varianteEpuisee: '{variante}, épuisée',
    retour: 'Retour',
    chargement: 'Chargement',
    surCinq: '{n} sur 5',
    photo: 'Photo {i} sur {n}',
    voirBoutique: 'Voir la boutique {boutique}',
    suiteEchouee: 'La suite n’a pas pu être chargée.',
    mois: [
      'janvier',
      'février',
      'mars',
      'avril',
      'mai',
      'juin',
      'juillet',
      'août',
      'septembre',
      'octobre',
      'novembre',
      'décembre',
    ],
  },
  mg: {
    onglets: { articles: 'Entana', directs: 'Mivantana', avis: 'Hevitra', apropos: 'Momba' },
    avis: 'Hevitra {n}',
    aucunAvis: 'Tsy misy hevitra',
    abonnes: 'mpanaraka',
    expedition: 'handefasana',
    jours: '{n} andro',
    jour: '1 andro',
    nouvelle: 'Fivarotana vaovao',
    ventesSuspendues: 'Tsy mivarotra aloha',
    epuise: 'Lany',
    videArticles: 'Mbola tsy misy entana',
    videArticlesCorps: 'Manomana ny entany {boutique}.',
    videDirects: 'Tsy misy mivantana aloha',
    aVenir: 'Ho avy',
    replays: 'Averina',
    enDirect: 'Mivantana',
    videAvis: 'Tsy misy hevitra aloha',
    acheteuseJp: 'Mpividy JP',
    reponseBoutique: 'Valin’ny fivarotana',
    depuis: 'Ao amin’ny JP hatramin’ny {mois}',
    ventesHonorees: 'Varotra {n} vita',
    sansPresentation: 'Mbola tsy nampahafantatra ny tenany.',
    plusPropose: 'Tsy amidy intsony ity.',
    introuvableBoutique: 'Tsy misy intsony ity fivarotana ity.',
    introuvableArticle: 'Tsy misy intsony ity entana ity.',
    erreur: 'Tsy hita ny fivarotana',
    horsLigne: 'Tsy misy tambajotra — ny farany hita',
    pasDeConnexion: 'Tsy misy tambajotra',
    reessayer: 'Andramo indray',
    voirVitrine: 'Jereo ny fivarotako',
    partager: 'Zarao ny rohy',
    presentation: 'Fampahafantarana',
    enregistrer: 'Tehirizo',
    variantes: 'HABE / LOKO',
    varianteEpuisee: '{variante}, lany',
    retour: 'Hiverina',
    chargement: 'Mandefa',
    surCinq: '{n} amin’ny 5',
    photo: 'Sary {i} amin’ny {n}',
    voirBoutique: 'Jereo ny fivarotana {boutique}',
    suiteEchouee: 'Tsy tonga ny tohiny.',
    mois: [
      'janoary',
      'febroary',
      'martsa',
      'aprily',
      'mey',
      'jona',
      'jolay',
      'aogositra',
      'septambra',
      'oktobra',
      'novambra',
      'desambra',
    ],
  },
};
