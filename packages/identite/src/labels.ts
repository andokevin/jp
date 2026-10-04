/**
 * Les libellés des trois écrans — repris de la maquette, mot pour mot
 *
 * **Pourquoi ils ne sont pas dans `@jp/i18n`.** Les catalogues partagés
 * imposent deux choses que ces chaînes-là ne peuvent pas tenir : un équivalent
 * ANGLAIS pour chaque clé, et une longueur mesurée contre lui. Or ces textes
 * n'existent qu'en malgache et en français — ce sont les mots de la maquette,
 * et les traduire en anglais pour satisfaire un test inventerait une langue
 * que personne ne lira sur cet écran. Les messages d'ERREUR, eux, restent dans
 * `@jp/i18n` : c'est le serveur qui les rend, déjà traduits.
 *
 * La bascule n'offre que MG et FR. Une personne arrivée en anglais lit le
 * français — la langue écrite courante à Madagascar.
 */
import { settings } from '@jp/contracts';
import type { Language } from '@jp/i18n';

/**
 * Les langues de l'écran. Depuis F0.8, la liste vient du contrat
 * (`settings.APP_LANGUAGES`) : c'est aussi ce que `PUT /moi/langue` accepte.
 */
export const SCREEN_LANGUAGES = settings.APP_LANGUAGES;
export type ScreenLanguage = settings.AppLanguage;

export function screenLanguage(language: Language): ScreenLanguage {
  return language === 'mg' ? 'mg' : 'fr';
}

export interface Labels {
  readonly brandTail: string;
  readonly screen1Title: string;
  readonly screen1Support: string;
  readonly screen1Label: string;
  readonly screen1Example: string;
  readonly screen1Help: string;
  readonly screen1Button: string;
  readonly screen2Title: string;
  readonly screen2Sent: string;
  readonly screen2Label: string;
  readonly screen2Validity: string;
  readonly screen2Resend: string;
  /** F0.14 — « Renvoyer le code dans 0:24 » tant que le débit minute court. */
  readonly screen2ResendIn: string;
  readonly screen2Button: string;
  /** F0.14 (RD-3, RD-8) — la carte neutre d'un refus de débit. */
  readonly rateLimited: string;
  /** F0.14 (RD-7) — l'aide au troisième envoi. */
  readonly noCodeTitle: string;
  readonly noCodeSpam: string;
  readonly noCodeTypo: string;
  readonly useAnotherAddress: string;
  readonly screen3Title: string;
  readonly screen3Label: string;
  readonly screen3Example: string;
  readonly screen3Help: string;
  readonly screen3Button: string;
  /**
   * Prend la place de `ecran1Soutien` quand on revient d'une session périmée.
   *
   * Les deux ne sont jamais utiles ensemble : « nous vous enverrons un code »
   * explique ce qui va se passer, « votre session a expiré » explique pourquoi
   * vous êtes là — et sous-entend la même suite. La boîte de soutien réserve
   * déjà deux lignes, donc l'échange ne décale rien.
   */
  readonly sessionExpired: string;
  /**
   * F0.2 — le SEUL cas où l'on explique pourquoi la session est tombée.
   *
   * Une réutilisation de jeton détectée *(spéc fonctionnelle §5.2)*. Les
   * autres fins de session — expiration, plafond des 180 jours, coupure
   * depuis un autre appareil, éviction par le plafond de cinq — partagent
   * `sessionExpired` : les distinguer n'apporterait rien à qui vient de se
   * faire couper volontairement, et renseignerait un attaquant.
   *
   * Le ton est celui de l'encart informatif de la maquette : neutre, gris-bleu,
   * jamais rouge. Ce n'est pas une faute de l'utilisatrice.
   */
  readonly sessionClosedForSecurity: string;
  readonly waiting: string;
  readonly edit: string;
  readonly offline: string;
  readonly languageOf: Readonly<Record<ScreenLanguage, string>>;

  // ── F0.2 · « Appareils connectés » ────────────────────────────────────────
  readonly settings: string;
  readonly devicesTitle: string;
  readonly devicesSubtitle: string;
  readonly thisDevice: string;
  readonly disconnect: string;
  readonly disconnectAll: string;
  readonly disconnectAllKeepsThis: string;
  readonly devicesAlone: string;
  readonly devicesAloneHelp: string;
  readonly devicesSecured: string;
  readonly devicesError: string;
  readonly devicesErrorHelp: string;
  readonly retry: string;
  /** Hors ligne avec une liste déjà reçue — on montre ce qu'on avait *(quatre états)*. */
  readonly offlineCached: string;
  readonly offlineAction: string;
  /**
   * Deux clés plutôt qu'un pluriel calculé.
   *
   * Le français accorde, le malgache non. Une seule chaîne à `{n}` aurait
   * produit « 1 appareils déconnectés » ; une fonction de pluriel aurait
   * importé une règle de grammaire par langue pour deux cas. Deux clés
   * suffisent, et le test de parité les garde alignées.
   */
  readonly devicesRevokedOne: string;
  readonly devicesRevokedMany: string;

  // ── F0.2 · les deux dialogues de confirmation ─────────────────────────────
  readonly confirmOneTitle: string;
  /**
   * ⚠️ **Le libellé d'appareil n'entre PAS dans cette phrase** *(décision D6)*.
   *
   * Il est rendu à part, entre guillemets et en typographie de contenu, puis
   * cette phrase le suit. Un `{device}` interpolé ici ferait passer un texte
   * fourni par l'appareil pour un texte de l'application — c'est exactement
   * l'usurpation d'affichage qu'on cherche à empêcher.
   */
  readonly confirmOneSuffix: string;
  readonly confirmAllTitle: string;
  readonly confirmAllBody: string;
  readonly confirmAllKeeps: string;
  readonly confirmAllButton: string;
  readonly cancel: string;

  // ── F0.2 · « Confirmez que c'est bien vous » ──────────────────────────────
  readonly reverifyTitle: string;
  readonly reverifyExplain: string;
  readonly reverifyPasswordLabel: string;
  /**
   * La bascule d'affichage du mot de passe.
   *
   * Deux libellés, parce que le contrôle CHANGE de sens selon son état : sur
   * un champ masqué il promet de montrer, sur un champ visible il promet de
   * masquer. Un libellé unique laisserait un lecteur d'écran annoncer
   * l'inverse de ce que le bouton fera.
   */
  readonly showPassword: string;
  readonly hidePassword: string;
  readonly reverifyUseCode: string;
  readonly reverifyCodeWillBeSent: string;
  readonly reverifyCodeSentTo: string;
  readonly reverifySend: string;
  readonly reverifyConfirm: string;
  readonly reverifyOffline: string;

  // ── F0.2 · la dernière activité d'une rangée ──────────────────────────────
  readonly lastActiveNow: string;
  readonly lastActiveMinutes: string;
  readonly lastActiveHours: string;
  readonly lastActiveDays: string;
  readonly lastActiveLong: string;
  readonly lastActiveRecent: string;
}

const MG: Labels = {
  brandTail: ' — Je prends',
  screen1Title: 'Ampidiro ny mailakao',
  screen1Support: 'Handefasanay kaody miisa 6',
  screen1Label: 'ADIRESY MAILAKA',
  screen1Example: 'anarana@ohatra.mg',
  screen1Help: 'Raha tsy mbola manana kaonty ianao, hoforonina ho anao izy',
  screen1Button: 'Tohizana',
  screen2Title: 'Ampidiro ny kaody',
  screen2Sent: 'Nalefa tany amin’ny',
  screen2Label: 'KAODY MIISA 6',
  screen2Validity: 'Manan-kery mandra-pahatongan’ny {time}',
  screen2Resend: 'Alefaso indray ny kaody',
  screen2ResendIn: 'Alefaso indray afaka {time}',
  screen2Button: 'Hamarino',
  rateLimited: 'Be loatra ny fangatahana. Andramo afaka {time}.',
  noCodeTitle: 'Tsy mahazo na inona na inona ve ianao?',
  noCodeSpam: 'Jereo ao amin’ny mailaka tsy ilaina (spam).',
  noCodeTypo: 'Mety diso soratra ny adiresy.',
  useAnotherAddress: 'Hampiasa adiresy hafa',
  screen3Title: 'Iza no anaranao ?',
  screen3Label: 'ANARANA',
  screen3Example: 'Hanta',
  screen3Help: 'Ho hitan’ny fivarotana io anarana io amin’ny baiko ataonao',
  screen3Button: 'Manomboka',
  // ⚠ NON CERTIFIÉE — proposée, en attente de relecture par un locuteur, au
  // même titre que les vingt-et-une autres.
  sessionExpired: 'Lany daty ny fidiranao. Ampidiro indray ny mailakao.',
  sessionClosedForSecurity: 'Noho ny fiarovana dia nakatona ity fidirana ity. Midira indray.',
  waiting: 'Andrasana...',
  edit: 'Hanova',
  offline: 'Tsy misy fifandraisana',
  languageOf: { mg: 'MG', fr: 'FR' },

  // ⚠ NON CERTIFIÉES — toutes les chaînes F0.2 ci-dessous sont proposées, en
  // attente de relecture par un locuteur natif. Elles ne sont pas des
  // traductions automatiques : elles suivent le registre des vingt-deux
  // premières, qui attendent la même relecture.
  settings: 'Kirakira',
  devicesTitle: 'Fitaovana mifandray',
  devicesSubtitle: 'Ireo fitaovana ifandraisanao amin’izao fotoana izao.',
  thisDevice: 'Ity fitaovana ity',
  disconnect: 'Esory',
  disconnectAll: 'Esory ny fitaovana hafa rehetra',
  disconnectAllKeepsThis: 'Hijanona mifandray ity fitaovana ity.',
  devicesAlone: 'Ity fitaovana ity ihany no ifandraisanao.',
  devicesAloneHelp: 'Tsy misy fifandraisana lavitra na fanampiny mahazo ny kaontinao JP.',
  devicesSecured: 'Voaro tsara ny kaonty',
  devicesError: 'Tsy afaka naseho ny lisitra.',
  devicesErrorHelp: 'Nisy fahatapahan’ny fifandraisana. Voaro ihany ny angonao manokana.',
  retry: 'Andramo indray',
  offlineCached: 'Tsy misy fifandraisana — lisitra farany voatahiry',
  offlineAction: 'Mila fifandraisana ity hetsika ity.',
  devicesRevokedOne: 'Fitaovana 1 nesorina',
  devicesRevokedMany: 'Fitaovana {n} nesorina',

  confirmOneTitle: 'Esorina ity fitaovana ity ?',
  confirmOneSuffix: 'dia tsy maintsy hifandray indray vao hampiasa ny kaontinao.',
  confirmAllTitle: 'Esorina ny fitaovana hafa rehetra ?',
  confirmAllBody: 'Fitaovana {n} no hesorina.',
  confirmAllKeeps: 'Hijanona mifandray ity fitaovana ity.',
  confirmAllButton: 'Esory ny {n}',
  cancel: 'Aoka ihany',

  reverifyTitle: 'Hamarino fa ianao tokoa',
  reverifyExplain:
    'Tsy azo foanana intsony ny fanesorana fitaovana. Hanontaniana indray mandeha ianao : manana 10 minitra hitantanana ny fitaovanao avy eo.',
  reverifyPasswordLabel: 'TENIMIAFINA',
  showPassword: 'Asehoy ny tenimiafina',
  hidePassword: 'Afeno ny tenimiafina',
  reverifyUseCode: 'Handray kaody amin’ny mailaka',
  reverifyCodeWillBeSent: 'Hisy kaody miisa 6 halefa any amin’ny',
  reverifyCodeSentTo: 'Kaody nalefa tany amin’ny',
  reverifySend: 'Handray ny kaody',
  reverifyConfirm: 'Hamarino',
  reverifyOffline: 'Mila fifandraisana vao afaka manesotra fitaovana.',

  lastActiveNow: 'Mavitrika izao',
  lastActiveMinutes: 'Mavitrika minitra vitsy lasa izay',
  lastActiveHours: '{n} ora lasa izay',
  lastActiveDays: '{n} andro lasa izay',
  lastActiveLong: 'Mihoatra ny iray volana lasa izay',
  lastActiveRecent: 'Vao nosokafana',
};

const FR: Labels = {
  brandTail: ' — Je prends',
  screen1Title: 'Entrez votre email',
  screen1Support: 'Nous vous enverrons un code à 6 chiffres',
  screen1Label: 'ADRESSE EMAIL',
  screen1Example: 'nom@exemple.mg',
  screen1Help: 'Si vous n’avez pas encore de compte, il sera créé pour vous',
  screen1Button: 'Continuer',
  screen2Title: 'Entrez le code',
  screen2Sent: 'Envoyé à',
  screen2Label: 'CODE À 6 CHIFFRES',
  screen2Validity: 'Valide encore {time}',
  screen2Resend: 'Renvoyer le code',
  screen2ResendIn: 'Renvoyer le code dans {time}',
  screen2Button: 'Vérifier',
  rateLimited: 'Trop de demandes. Réessayez dans {time}.',
  noCodeTitle: 'Vous ne recevez rien ?',
  noCodeSpam: 'Vérifiez vos courriers indésirables.',
  noCodeTypo: 'L’adresse est peut-être mal écrite.',
  useAnotherAddress: 'Utiliser une autre adresse',
  screen3Title: 'Comment vous appelez-vous ?',
  screen3Label: 'PRÉNOM',
  screen3Example: 'Hanta',
  screen3Help: 'Les boutiques verront ce prénom sur vos commandes',
  screen3Button: 'Commencer',
  sessionExpired: 'Votre session a expiré. Entrez à nouveau votre adresse.',
  sessionClosedForSecurity: 'Par sécurité, cette session a été fermée. Reconnectez-vous.',
  waiting: 'Veuillez patienter...',
  edit: 'Changer',
  offline: 'Pas de connexion',
  languageOf: { mg: 'MG', fr: 'FR' },

  settings: 'Paramètres',
  devicesTitle: 'Appareils connectés',
  devicesSubtitle: 'Les appareils où vous êtes connectée en ce moment.',
  thisDevice: 'Cet appareil',
  disconnect: 'Déconnecter',
  disconnectAll: 'Déconnecter tous les autres appareils',
  disconnectAllKeepsThis: 'Cet appareil restera connecté.',
  devicesAlone: 'Vous n’êtes connectée que sur cet appareil.',
  devicesAloneHelp: 'Aucune session distante ou secondaire n’a accès à votre compte JP.',
  devicesSecured: 'Compte parfaitement sécurisé',
  devicesError: 'La liste n’a pas pu être chargée.',
  devicesErrorHelp:
    'Une interruption réseau est survenue. Vos données personnelles restent protégées.',
  retry: 'Réessayer',
  offlineCached: 'Pas de connexion — liste affichée depuis la dernière consultation',
  offlineAction: 'Connexion requise pour cette action.',
  devicesRevokedOne: '1 appareil déconnecté',
  devicesRevokedMany: '{n} appareils déconnectés',

  confirmOneTitle: 'Déconnecter cet appareil ?',
  confirmOneSuffix: 'devra se reconnecter pour utiliser votre compte.',
  confirmAllTitle: 'Déconnecter tous les autres appareils ?',
  confirmAllBody: '{n} appareils seront déconnectés.',
  confirmAllKeeps: 'Cet appareil restera connecté.',
  confirmAllButton: 'Déconnecter les {n}',
  cancel: 'Annuler',

  reverifyTitle: 'Confirmez que c’est bien vous',
  reverifyExplain:
    'Déconnecter un appareil est définitif. Nous vous le redemandons une seule fois : vous aurez ensuite 10 minutes pour gérer vos appareils.',
  reverifyPasswordLabel: 'MOT DE PASSE',
  showPassword: 'Afficher le mot de passe',
  hidePassword: 'Masquer le mot de passe',
  reverifyUseCode: 'Recevoir un code par email',
  reverifyCodeWillBeSent: 'Un code à 6 chiffres sera envoyé à',
  reverifyCodeSentTo: 'Code envoyé à',
  reverifySend: 'Recevoir le code',
  reverifyConfirm: 'Confirmer',
  reverifyOffline: 'Vérification réseau requise pour autoriser la révocation d’appareils.',

  lastActiveNow: 'Actif maintenant',
  lastActiveMinutes: 'Actif il y a quelques minutes',
  lastActiveHours: 'Il y a {n} h',
  lastActiveDays: 'Il y a {n} jours',
  lastActiveLong: 'Il y a plus d’un mois',
  lastActiveRecent: 'Ouvert récemment',
};

export const LABELS: Readonly<Record<ScreenLanguage, Labels>> = { mg: MG, fr: FR };

/**
 * F0.14 — une attente à l'écran : « 0:24 » sous la minute (un décompte qui
 * défile), sinon « 4 min », arrondi AU-DESSUS comme le serveur — annoncer
 * moins que l'attente réelle ferait revenir trop tôt.
 */
export function waitLabel(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return `0:${String(s).padStart(2, '0')}`;
  const min = Math.ceil(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

/** Remplace `{time}` — même convention que `translate` de `@jp/i18n`. */
export function withTime(template: string, time: string): string {
  return template.replace('{time}', time);
}

/** Remplace `{n}`. Même convention que `withTime`, pour les décomptes d'appareils. */
export function withCount(template: string, n: number): string {
  return template.replace('{n}', String(n));
}

/**
 * Le libellé de la bannière verte : « 1 appareil déconnecté », « 3 appareils
 * déconnectés ».
 *
 * L'accord du français est porté par DEUX clés, pas par une règle de pluriel —
 * voir le commentaire de `devicesRevokedOne`.
 */
export function revokedLabel(labels: Labels, n: number): string {
  return n === 1 ? labels.devicesRevokedOne : withCount(labels.devicesRevokedMany, n);
}
