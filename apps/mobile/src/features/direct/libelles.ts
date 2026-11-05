/**
 * V2-4a — les mots du direct. MG et FR ; ⚠ le malgache est proposé, non
 * certifié : il attend une relecture par un locuteur.
 */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesDirect {
  readonly statuts: Readonly<Record<'scheduled' | 'ongoing' | 'paused' | 'ended', string>>;
  readonly enDirect: string;
  readonly enDirectMaintenant: string;
  readonly videoBientot: string;
  readonly aLecran: string;
  readonly rienALecran: string;
  readonly jePrends: string;
  readonly epuise: string;
  readonly aussiCeSoir: string;
  readonly chat: string;
  readonly ecrire: string;
  readonly envoyer: string;
  readonly connexionChat: string;
  readonly coordonnees: string;
  readonly cliente: string;
  readonly masquer: string;
  readonly retablir: string;
  readonly masque: string;
  readonly aVenir: string;
  readonly termine: string;
  // ── La boutique ───────────────────────────────────────────────────────
  readonly mesDirects: string;
  readonly preparer: string;
  readonly aucunDirect: string;
  readonly titre: string;
  readonly titreExemple: string;
  readonly quand: string;
  readonly quands: Readonly<Record<'maintenant' | 'dans1h' | 'ce_soir' | 'demain', string>>;
  readonly articlesSoiree: string;
  /** « {n} articles préparés » */
  readonly prepares: (n: number) => string;
  readonly aucunArticleEnLigne: string;
  readonly creer: string;
  readonly demarrer: string;
  readonly reprendre: string;
  readonly pause: string;
  readonly terminer: string;
  readonly terminerConfirmer: string;
  readonly terminerAide: string;
  readonly annuler: string;
  readonly montrer: string;
  readonly retirerEcran: string;
  /** « {n} en cours · {f} en file · {v} payés » */
  readonly reservations: (a: number, f: number, v: number) => string;
  readonly disponibles: (n: number) => string;
  readonly videoFactice: string;
  readonly bilan: string;
  readonly vendus: (n: number) => string;
  readonly duree: string;
  readonly expirees: (n: number) => string;
  readonly invendus: string;
  readonly invendusAide: string;
  readonly toutPris: string;
  readonly articles: (n: number) => string;
  readonly chargement: string;
  readonly erreur: string;
  readonly horsLigne: string;
  readonly reessayer: string;
  /**
   * Revue UX V2 — un direct jamais lancé s'« annule » : la confirmation dit
   * ce qui se passe (il ne pourra plus être lancé), et le bouton de retrait
   * ne porte plus le même mot que l'action (« Annuler » / « Annuler »).
   */
  readonly annulerDirect: string;
  readonly annulerDirectConfirmer: string;
  readonly annulerDirectAide: string;
  readonly garder: string;
}

const FR: LibellesDirect = {
  annulerDirect: 'Annuler le direct',
  annulerDirectConfirmer: 'Annuler ce direct ?',
  annulerDirectAide: 'Il ne pourra plus être lancé : il faudra en préparer un autre.',
  garder: 'Garder',
  statuts: { scheduled: 'À venir', ongoing: 'EN DIRECT', paused: 'En pause', ended: 'Terminé' },
  enDirect: 'EN DIRECT',
  enDirectMaintenant: 'En direct maintenant',
  videoBientot: 'La vidéo arrive bientôt. Suivez l’article à l’écran et le chat.',
  aLecran: 'À l’écran',
  rienALecran: 'La boutique va montrer un article.',
  jePrends: 'Je prends',
  epuise: 'Épuisé',
  aussiCeSoir: 'Aussi ce soir',
  chat: 'Chat',
  ecrire: 'Écrire un message',
  envoyer: 'Envoyer',
  connexionChat: 'Connectez-vous pour écrire.',
  coordonnees: 'Pas de numéro de téléphone : posez vos questions ici.',
  cliente: 'Une cliente',
  masquer: 'Masquer',
  retablir: 'Rétablir',
  masque: 'Masqué',
  aVenir: 'Le direct n’a pas encore commencé.',
  termine: 'Ce direct est terminé.',
  mesDirects: 'Mes directs',
  preparer: 'Préparer un direct',
  aucunDirect: 'Pas encore de direct. Préparez le premier : un titre, quelques articles.',
  titre: 'Titre du direct',
  titreExemple: 'Arrivage robes wax',
  quand: 'Quand',
  quands: {
    maintenant: 'Maintenant',
    dans1h: 'Dans 1 h',
    ce_soir: 'Ce soir 19 h',
    demain: 'Demain 19 h',
  },
  articlesSoiree: 'Mes articles pour ce direct',
  prepares: (n) => (n === 1 ? '1 article préparé' : `${n} articles préparés`),
  aucunArticleEnLigne: 'Aucun article en ligne : mettez-en en ligne pour les montrer.',
  creer: 'Créer le direct',
  demarrer: 'Passer en direct',
  reprendre: 'Reprendre le direct',
  pause: 'Pause',
  terminer: 'Terminer',
  terminerConfirmer: 'Terminer le direct ?',
  terminerAide: 'Les réservations en cours restent valables jusqu’à leur fin.',
  annuler: 'Annuler',
  montrer: 'Montrer',
  retirerEcran: 'Retirer de l’écran',
  reservations: (a, f, v) => `${a} en cours · ${f} en file · ${v} payés`,
  disponibles: (n) => (n === 0 ? 'Épuisé' : `${n} dispo`),
  videoFactice: 'Vidéo : bientôt. Le reste fonctionne déjà — montrez, vendez, répondez.',
  bilan: 'Bilan',
  vendus: (n) => (n === 1 ? '1 vendu' : `${n} vendus`),
  duree: 'Durée',
  expirees: (n) => (n === 1 ? '1 réservation expirée' : `${n} réservations expirées`),
  invendus: 'Montrés, jamais pris',
  invendusAide: 'Souvent un prix trop haut : essayez une promotion.',
  toutPris: 'Tout ce qui a été montré a été pris.',
  articles: (n) => (n === 1 ? '1 article' : `${n} articles`),
  chargement: 'Chargement…',
  erreur: 'Le direct n’a pas pu être lu.',
  horsLigne: 'Pas de connexion. Reprise dès que le réseau revient.',
  reessayer: 'Réessayer',
};

const MG: LibellesDirect = {
  annulerDirect: 'Foano ny mivantana',
  annulerDirectConfirmer: 'Hofoanana ity mivantana ity ?',
  annulerDirectAide: 'Tsy ho azo alefa intsony izy : mila manomana hafa ianao.',
  garder: 'Tazomy',
  statuts: { scheduled: 'Ho avy', ongoing: 'MIVANTANA', paused: 'Mijanona kely', ended: 'Vita' },
  enDirect: 'MIVANTANA',
  enDirectMaintenant: 'Mivantana izao',
  videoBientot: 'Ho tonga tsy ho ela ny horonan-tsary. Araho ny entana aseho sy ny resaka.',
  aLecran: 'Aseho izao',
  rienALecran: 'Hampiseho entana ny fivarotana.',
  jePrends: 'Raisiko',
  epuise: 'Lany',
  aussiCeSoir: 'Koa anio hariva',
  chat: 'Resaka',
  ecrire: 'Manoratra hafatra',
  envoyer: 'Alefa',
  connexionChat: 'Midira raha hanoratra.',
  coordonnees: 'Tsy misy laharana finday : apetraho eto ny fanontanianao.',
  cliente: 'Mpividy iray',
  masquer: 'Afeno',
  retablir: 'Avereno',
  masque: 'Miafina',
  aVenir: 'Mbola tsy nanomboka ny mivantana.',
  termine: 'Vita ity mivantana ity.',
  mesDirects: 'Ireo mivantanako',
  preparer: 'Hanomana mivantana',
  aucunDirect: 'Mbola tsy misy mivantana. Omano ny voalohany : lohateny, entana vitsivitsy.',
  titre: 'Lohatenin’ny mivantana',
  titreExemple: 'Akanjo wax vao tonga',
  quand: 'Rahoviana',
  quands: {
    maintenant: 'Izao',
    dans1h: 'Afaka 1 ora',
    ce_soir: 'Anio 19 ora',
    demain: 'Rahampitso 19 ora',
  },
  articlesSoiree: 'Ny entako ho an’ity mivantana ity',
  prepares: (n) => `Entana ${n} vonona`,
  aucunArticleEnLigne: 'Tsy misy entana aseho : asehoy aloha vao afaka asehonao eto.',
  creer: 'Foròny ny mivantana',
  demarrer: 'Manomboka mivantana',
  reprendre: 'Tohizo ny mivantana',
  pause: 'Ijanòna',
  terminer: 'Farano',
  terminerConfirmer: 'Hamarana ny mivantana ?',
  terminerAide: 'Mbola manan-kery hatramin’ny fiafarany ireo voatahiry.',
  annuler: 'Aoka ihany',
  montrer: 'Asehoy',
  retirerEcran: 'Esory amin’ny efijery',
  reservations: (a, f, v) => `${a} mandeha · ${f} miandry · ${v} voaloa`,
  disponibles: (n) => (n === 0 ? 'Lany' : `${n} misy`),
  videoFactice: 'Horonan-tsary : tsy ho ela. Efa mandeha ny ambiny — asehoy, amidio, valio.',
  bilan: 'Tatitra',
  vendus: (n) => `${n} lafo`,
  duree: 'Faharetany',
  expirees: (n) => `Fitahirizana ${n} lany daty`,
  invendus: 'Naseho, tsy nisy naka',
  invendusAide: 'Matetika lafo loatra : andramo ny fihenam-bidy.',
  toutPris: 'Nalaina daholo izay naseho.',
  articles: (n) => `Entana ${n}`,
  chargement: 'Mampiditra…',
  erreur: 'Tsy voavaky ny mivantana.',
  horsLigne: 'Tsy misy fifandraisana. Hitohy rehefa miverina ny tambajotra.',
  reessayer: 'Andramo indray',
};

export const LIBELLES_DIRECT: Readonly<Record<ScreenLanguage, LibellesDirect>> = { fr: FR, mg: MG };
