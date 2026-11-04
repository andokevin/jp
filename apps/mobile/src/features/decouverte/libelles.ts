/** Lot B — les libellés de la découverte, sur l'accueil. */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesDecouverte {
  readonly boutiques: string;
  readonly nouveautes: string;
  readonly tout: string;
  /** « {n} » : le nombre d'articles disponibles. */
  readonly articles: string;
  readonly unArticle: string;
  readonly voirPlus: string;
  readonly reessayer: string;
  readonly vide: string;
  readonly videCategorie: string;
  readonly horsLigne: string;
  readonly erreur: string;
  // ── V2-1 — recherche, filtres, tri ──
  readonly rechercher: string;
  readonly effacerTexte: string;
  readonly recentes: string;
  readonly oublierRecentes: string;
  readonly filtres: string;
  /** « {n} » : le nombre de filtres posés. */
  readonly filtresN: string;
  readonly tris: Readonly<Record<'recent' | 'prix_croissant' | 'prix_decroissant', string>>;
  readonly trier: string;
  readonly tailles: string;
  readonly budget: string;
  readonly prixMin: string;
  readonly prixMax: string;
  readonly etat: string;
  readonly voirResultats: string;
  readonly toutEffacer: string;
  /** « {n} » */
  readonly resultats: string;
  readonly unResultat: string;
  readonly aucunResultat: string;
  readonly prixInverse: string;
}

export const LIBELLES_DECOUVERTE: Readonly<Record<ScreenLanguage, LibellesDecouverte>> = {
  fr: {
    boutiques: 'Boutiques vérifiées',
    nouveautes: 'Nouveautés',
    tout: 'Tout',
    articles: '{n} articles',
    unArticle: '1 article',
    voirPlus: 'Voir plus',
    reessayer: 'Réessayer',
    vide: 'Aucun article en vente pour l’instant. Revenez bientôt.',
    videCategorie: 'Rien dans cette catégorie pour l’instant.',
    horsLigne: 'Pas de connexion. Les boutiques s’afficheront au retour du réseau.',
    erreur: 'Impossible de charger les boutiques.',
    rechercher: 'Rechercher un article, une marque…',
    effacerTexte: 'Effacer la recherche',
    recentes: 'Recherches récentes',
    oublierRecentes: 'Effacer',
    filtres: 'Filtres',
    filtresN: 'Filtres ({n})',
    tris: {
      recent: 'Les plus récents',
      prix_croissant: 'Prix croissant',
      prix_decroissant: 'Prix décroissant',
    },
    trier: 'Trier',
    tailles: 'Taille',
    budget: 'Budget (Ar)',
    prixMin: 'Minimum',
    prixMax: 'Maximum',
    etat: 'État',
    voirResultats: 'Voir les résultats',
    toutEffacer: 'Tout effacer',
    resultats: '{n} résultats',
    unResultat: '1 résultat',
    aucunResultat: 'Aucun article ne correspond. Essayez avec moins de filtres.',
    prixInverse: 'Le minimum dépasse le maximum.',
  },
  mg: {
    boutiques: 'Fivarotana voamarina',
    nouveautes: 'Vaovao',
    tout: 'Rehetra',
    articles: 'Entana {n}',
    unArticle: 'Entana 1',
    voirPlus: 'Hijery bebe kokoa',
    reessayer: 'Andramo indray',
    vide: 'Mbola tsy misy entana amidy aloha. Miverena tsy ho ela.',
    videCategorie: 'Mbola tsy misy na inona na inona amin’ity sokajy ity.',
    horsLigne: 'Tsy misy tambajotra. Hiseho ireo fivarotana rehefa miverina ny tambajotra.',
    erreur: 'Tsy azo nalaina ireo fivarotana.',
    rechercher: 'Hitady entana, marika…',
    effacerTexte: 'Fafao ny fikarohana',
    recentes: 'Fikarohana farany',
    oublierRecentes: 'Fafao',
    filtres: 'Sivana',
    filtresN: 'Sivana ({n})',
    tris: {
      recent: 'Ny vaovao indrindra',
      prix_croissant: 'Vidiny miakatra',
      prix_decroissant: 'Vidiny midina',
    },
    trier: 'Alamino',
    tailles: 'Habe',
    budget: 'Teti-bola (Ar)',
    prixMin: 'Farafahakeliny',
    prixMax: 'Farafahabetsany',
    etat: 'Toetra',
    voirResultats: 'Jereo ny vokatra',
    toutEffacer: 'Fafao daholo',
    resultats: 'Vokatra {n}',
    unResultat: 'Vokatra 1',
    aucunResultat: 'Tsy misy entana mifanaraka. Andramo amin’ny sivana vitsy kokoa.',
    prixInverse: 'Ambony noho ny farafahabetsany ny farafahakeliny.',
  },
};
