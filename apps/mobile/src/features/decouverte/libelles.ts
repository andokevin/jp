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
  /** Revue UX V2 — ce que lit le lecteur d'écran pendant le squelette. */
  readonly chargement: string;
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
    chargement: 'Chargement des nouveautés…',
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
    chargement: 'Mampiditra ny vaovao…',
  },
};
