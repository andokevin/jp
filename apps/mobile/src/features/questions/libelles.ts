/** V2-6 — les mots des questions publiques. ⚠ Le malgache attend une relecture. */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesQuestions {
  /** « Questions (3) » */
  readonly titre: (n: number) => string;
  readonly aucune: string;
  /** « Voir les 12 questions » */
  readonly voirToutes: (n: number) => string;
  readonly reduire: string;
  readonly poser: string;
  readonly exemple: string;
  readonly envoyer: string;
  readonly connexion: string;
  readonly cliente: string;
  readonly vous: string;
  readonly reponseBoutique: string;
  readonly enAttente: string;
  readonly publique: string;
  readonly refus: Readonly<Record<'coordonnees' | 'sortie', string>>;
  readonly envoyee: string;
  // ── La boutique ───────────────────────────────────────────────────────
  readonly entree: string;
  readonly ecranTitre: string;
  /** « À répondre (2) » */
  readonly aRepondre: (n: number) => string;
  readonly toutes: string;
  readonly repondre: string;
  readonly modifierReponse: string;
  readonly votreReponse: string;
  readonly masquer: string;
  readonly retablir: string;
  readonly masquee: string;
  readonly aucuneARepondre: string;
  readonly aucuneARepondreAide: string;
  readonly chargement: string;
  readonly erreur: string;
  readonly horsLigne: string;
  readonly reessayer: string;
  readonly voirPlus: string;
  readonly mois: readonly string[];
}

export const LIBELLES_QUESTIONS: Readonly<Record<ScreenLanguage, LibellesQuestions>> = {
  fr: {
    titre: (n) => `Questions (${n})`,
    aucune: 'Pas encore de question. Posez la première : la boutique répond ici, pour toutes.',
    voirToutes: (n) => `Voir les ${n} questions`,
    reduire: 'Réduire',
    poser: 'Posez votre question',
    exemple: 'La taille M taille-t-elle grand ?',
    envoyer: 'Envoyer',
    connexion: 'Connectez-vous pour poser une question.',
    cliente: 'Une cliente',
    vous: 'Vous',
    reponseBoutique: 'Réponse de la boutique',
    enAttente: 'En attente de réponse',
    publique: 'Votre question et la réponse seront visibles par toutes.',
    refus: {
      coordonnees:
        'Les numéros de téléphone ne sont pas autorisés — posez votre question ici, la boutique vous répondra publiquement.',
      sortie: 'Restez sur JP : la boutique vous répondra ici, publiquement.',
    },
    envoyee: 'Question envoyée. Vous serez prévenue de la réponse.',
    entree: 'Questions des clientes',
    ecranTitre: 'Questions des clientes',
    aRepondre: (n) => `À répondre (${n})`,
    toutes: 'Toutes',
    repondre: 'Répondre',
    modifierReponse: 'Modifier la réponse',
    votreReponse: 'Votre réponse, visible par toutes',
    masquer: 'Masquer',
    retablir: 'Rétablir',
    masquee: 'Masquée',
    aucuneARepondre: 'Aucune question en attente.',
    aucuneARepondreAide: 'Les questions posées sur vos fiches arrivent ici.',
    chargement: 'Chargement…',
    erreur: 'Les questions n’ont pas pu être lues.',
    horsLigne: 'Pas de connexion.',
    reessayer: 'Réessayer',
    voirPlus: 'Voir plus',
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
  },
  mg: {
    titre: (n) => `Fanontaniana (${n})`,
    aucune: 'Mbola tsy misy fanontaniana. Apetraho ny voalohany : eto no hamaly ny fivarotana.',
    voirToutes: (n) => `Jereo ireo fanontaniana ${n}`,
    reduire: 'Ahena',
    poser: 'Apetraho ny fanontanianao',
    exemple: 'Lehibe ve ny habe M ?',
    envoyer: 'Alefa',
    connexion: 'Midira raha hametraka fanontaniana.',
    cliente: 'Mpividy iray',
    vous: 'Ianao',
    reponseBoutique: 'Valin’ny fivarotana',
    enAttente: 'Miandry valiny',
    publique: 'Hitan’ny rehetra ny fanontanianao sy ny valiny.',
    refus: {
      coordonnees:
        'Tsy azo atao ny laharana finday — apetraho eto ny fanontanianao, hamaly ampahibemaso ny fivarotana.',
      sortie: 'Mijanòna ao amin’ny JP : eto no hamaly ny fivarotana.',
    },
    envoyee: 'Lasa ny fanontaniana. Hampahafantarina anao ny valiny.',
    entree: 'Fanontanian’ny mpividy',
    ecranTitre: 'Fanontanian’ny mpividy',
    aRepondre: (n) => `Hovaliana (${n})`,
    toutes: 'Rehetra',
    repondre: 'Valio',
    modifierReponse: 'Ovay ny valiny',
    votreReponse: 'Ny valinao, hitan’ny rehetra',
    masquer: 'Afeno',
    retablir: 'Avereno',
    masquee: 'Miafina',
    aucuneARepondre: 'Tsy misy fanontaniana miandry.',
    aucuneARepondreAide: 'Eto no tonga ny fanontaniana apetraka amin’ny entanao.',
    chargement: 'Mampiditra…',
    erreur: 'Tsy voavaky ny fanontaniana.',
    horsLigne: 'Tsy misy fifandraisana.',
    reessayer: 'Andramo indray',
    voirPlus: 'Hijery bebe kokoa',
    mois: ['Jan', 'Feb', 'Mar', 'Apr', 'Mey', 'Jon', 'Jol', 'Aog', 'Sep', 'Okt', 'Nov', 'Des'],
  },
};
