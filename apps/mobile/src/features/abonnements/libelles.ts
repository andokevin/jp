/**
 * V2-3 — les mots des abonnements (F7.1, F7.15). MG et FR ; ⚠ le malgache
 * est proposé, non certifié : il attend une relecture par un locuteur.
 */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesAbonnements {
  readonly suivre: string;
  readonly suivi: string;
  /** « Suivre {boutique} » (lecteur d'écran). */
  readonly suivreA11y: string;
  /** « Ne plus suivre {boutique} » (lecteur d'écran). */
  readonly nePlusSuivreA11y: string;
  readonly connexion: string;
  readonly mesAbonnements: string;
  readonly aucunAbonnement: string;
  readonly aucunAbonnementAide: string;
  readonly nouveautes: (n: number) => string;
  readonly calme: string;
  readonly promosOn: string;
  readonly promosOff: string;
  /** « {boutique} : promotions coupées, vous restez abonnée. » */
  readonly promosCoupees: string;
  /** « {boutique} : promotions rétablies. » */
  readonly promosRetablies: string;
  readonly nePlusSuivre: string;
  readonly mesAbonnees: string;
  readonly abonnees: (n: number) => string;
  /** « +{n} sur 30 jours » */
  readonly progression: string;
  /** « Depuis le {date} » */
  readonly depuis: string;
  readonly anonyme: string;
  readonly aucuneAbonnee: string;
  readonly confidentialite: string;
  readonly voirPlus: string;
  readonly chargement: string;
  readonly erreur: string;
  readonly horsLigne: string;
  readonly reessayer: string;
  readonly mois: readonly string[];
  /** Revue UX V2 — « Ne plus suivre {boutique} ? » : la confirmation. */
  readonly nePlusSuivreTitre: string;
  readonly nePlusSuivreTexte: string;
  readonly annuler: string;
  /** Revue UX V2 — le nom stable de l'interrupteur (son état est lu à part). */
  readonly promosA11y: string;
}

const FR: LibellesAbonnements = {
  nePlusSuivreTitre: 'Ne plus suivre {boutique} ?',
  nePlusSuivreTexte:
    'Ses nouveautés et ses promotions n’arriveront plus dans votre fil. Vous pourrez la suivre à nouveau depuis sa vitrine.',
  annuler: 'Annuler',
  promosA11y: 'Notifications de promotions de {boutique}',
  suivre: 'Suivre',
  suivi: '✓ Suivi',
  suivreA11y: 'Suivre {boutique}',
  nePlusSuivreA11y: 'Ne plus suivre {boutique}',
  connexion: 'Connectez-vous pour suivre cette boutique.',
  mesAbonnements: 'Mes abonnements',
  aucunAbonnement: 'Vous ne suivez aucune boutique pour l’instant.',
  aucunAbonnementAide: 'Touchez « Suivre » sur une vitrine : ses nouveautés arriveront ici.',
  nouveautes: (n) => (n === 1 ? '1 nouveauté cette semaine' : `${n} nouveautés cette semaine`),
  calme: 'Pas de nouveauté cette semaine',
  promosOn: 'Promotions activées',
  promosOff: 'Promotions coupées',
  promosCoupees: '{boutique} : promotions coupées, vous restez abonnée.',
  promosRetablies: '{boutique} : promotions rétablies.',
  nePlusSuivre: 'Ne plus suivre',
  mesAbonnees: 'Mes abonnées',
  abonnees: (n) => (n === 1 ? '1 abonnée' : `${n} abonnées`),
  progression: '+{n} sur 30 jours',
  depuis: 'Depuis le {date}',
  anonyme: 'Une cliente',
  aucuneAbonnee: 'Pas encore d’abonnée. Partagez le lien de votre vitrine.',
  confidentialite: 'Ni adresse ni numéro : seulement le prénom et la date.',
  voirPlus: 'Voir plus',
  chargement: 'Chargement…',
  erreur: 'La liste n’a pas pu être lue.',
  horsLigne: 'Pas de connexion. Ce qui s’affiche peut dater.',
  reessayer: 'Réessayer',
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

const MG: LibellesAbonnements = {
  nePlusSuivreTitre: 'Tsy hanaraka an’i {boutique} intsony ?',
  nePlusSuivreTexte:
    'Tsy ho tonga ao amin’ny lisitrao intsony ny vaovao sy ny fihenam-bidiny. Afaka manaraka azy indray ianao avy eo amin’ny fivarotany.',
  annuler: 'Aoka ihany',
  promosA11y: 'Fampahafantarana fihenam-bidy avy amin’i {boutique}',
  suivre: 'Araho',
  suivi: '✓ Arahina',
  suivreA11y: 'Araho {boutique}',
  nePlusSuivreA11y: 'Aza arahina intsony {boutique}',
  connexion: 'Midira raha hanaraka ity fivarotana ity.',
  mesAbonnements: 'Ireo arahiko',
  aucunAbonnement: 'Mbola tsy manaraka fivarotana ianao.',
  aucunAbonnementAide: 'Tsindrio « Araho » eo amin’ny fivarotana : ho tonga eto ny vaovaony.',
  nouveautes: (n) => `Vaovao ${n} tamin’ity herinandro ity`,
  calme: 'Tsy misy vaovao tamin’ity herinandro ity',
  promosOn: 'Mandeha ny fihenam-bidy',
  promosOff: 'Tapaka ny fihenam-bidy',
  promosCoupees: '{boutique} : tapaka ny fihenam-bidy, mbola manaraka ianao.',
  promosRetablies: '{boutique} : averina ny fihenam-bidy.',
  nePlusSuivre: 'Aza arahina intsony',
  mesAbonnees: 'Ireo manaraka ahy',
  abonnees: (n) => `Mpanaraka ${n}`,
  progression: '+{n} tao anatin’ny 30 andro',
  depuis: 'Hatramin’ny {date}',
  anonyme: 'Mpividy iray',
  aucuneAbonnee: 'Mbola tsy misy mpanaraka. Zarao ny rohin’ny fivarotanao.',
  confidentialite: 'Tsy misy adiresy na laharana : anarana sy daty ihany.',
  voirPlus: 'Hijery bebe kokoa',
  chargement: 'Mampiditra…',
  erreur: 'Tsy voavaky ny lisitra.',
  horsLigne: 'Tsy misy fifandraisana. Mety efa taloha ny hita.',
  reessayer: 'Andramo indray',
  mois: ['Jan', 'Feb', 'Mar', 'Apr', 'Mey', 'Jon', 'Jol', 'Aog', 'Sep', 'Okt', 'Nov', 'Des'],
};

export const LIBELLES_ABONNEMENTS: Readonly<Record<ScreenLanguage, LibellesAbonnements>> = {
  fr: FR,
  mg: MG,
};
