/**
 * F6.3 / F6.4 — la microcopie du signalement. Malagasy à relire par l'équipe.
 *
 * **Jamais** une phrase qui laisse croire que JP rembourse, arbitre ou garde
 * l'argent (RB12, `DP-05`) : le signalement est enregistré et compte dans la
 * note publique de la boutique — c'est tout ce qui est promis.
 */
import type { dispute } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesLitige {
  readonly entreeAcheteuse: string;
  readonly entreeSuivi: string;
  readonly titre: string;
  readonly question: string;
  readonly motifs: Readonly<Record<dispute.DisputeReason, string>>;
  readonly description: string;
  readonly descriptionAide: string;
  readonly ajouterPhoto: string;
  readonly photosAide: string;
  readonly envoyer: string;
  readonly information: string;
  readonly pied: string;
  readonly statuts: Readonly<Record<dispute.DisputeStatus, string>>;
  readonly compteAcheteuse: string;
  readonly compteBoutique: string;
  readonly regleLe: string;
  readonly proposition: string;
  /** RS-7 — sous chaque proposition : qui rembourse. */
  readonly parLaBoutique: string;
  readonly cestRegle: string;
  readonly votreMessage: string;
  readonly proposer: string;
  readonly envoyerMessage: string;
  readonly clos: string;
  readonly envoi: string;
  readonly erreurs: Readonly<
    Record<
      | 'SIGNALEMENT_IMPOSSIBLE'
      | 'DOSSIER_DEJA_OUVERT'
      | 'SIGNALEMENT_CLOS'
      | 'PROPOSITION_RESERVEE'
      | 'RESOLUTION_RESERVEE'
      | 'PHOTO_INVALIDE',
      string
    >
  >;
  /** F6.1 — l'avis. */
  readonly avisEntree: string;
  /** « Votre avis : {etoiles} » */
  readonly avisDonne: string;
  readonly avisTitre: string;
  readonly avisNote: string;
  readonly avisTaille: string;
  readonly tailles: Readonly<Record<dispute.SizeFit, string>>;
  readonly avisCommentaire: string;
  readonly avisPublier: string;
  readonly avisPied: string;
  readonly avisMerci: string;
  /** Lecteur d'écran : « {n} étoiles sur 5 » */
  readonly etoilesLu: string;
  readonly erreursAvis: Readonly<Record<'AVIS_IMPOSSIBLE' | 'AVIS_DEJA_LAISSE', string>>;
  readonly erreur: string;
  readonly horsLigne: string;
  readonly reessayer: string;
}

export const LIBELLES_LITIGE: Readonly<Record<ScreenLanguage, LibellesLitige>> = {
  fr: {
    entreeAcheteuse: 'Il y a un problème',
    entreeSuivi: 'Signalement',
    titre: 'Signaler un problème',
    question: 'Que s’est-il passé ?',
    motifs: {
      not_received: 'Je n’ai pas reçu mon colis',
      damaged: 'L’article est abîmé',
      not_as_described: 'Ce n’est pas ce que j’ai commandé',
      wrong_size: 'La taille ne va pas',
      other: 'Autre',
    },
    description: 'Expliquez',
    descriptionAide: 'Ce qui ne va pas, en quelques phrases (10 caractères au moins).',
    ajouterPhoto: '+ Ajouter une photo',
    photosAide: 'Les photos aident beaucoup (4 au plus).',
    envoyer: 'Envoyer mon signalement',
    information:
      'Votre signalement est enregistré et compte dans la note publique de la boutique tant qu’il n’est pas réglé.',
    pied: 'Vous échangez avec la boutique ici, par écrit.',
    statuts: { open: 'Ouvert', discussing: 'En discussion', resolved: 'Réglé' },
    compteAcheteuse:
      'Ce signalement compte dans la note de la boutique tant qu’il n’est pas réglé.',
    compteBoutique:
      'Ce signalement compte dans votre note tant que l’acheteuse ne l’a pas dit réglé.',
    regleLe: 'Réglé le {date}.',
    proposition: 'Proposition de la boutique',
    parLaBoutique: 'Le remboursement est fait par la boutique, pas par JP.',
    cestRegle: 'C’est réglé',
    votreMessage: 'Votre message',
    proposer: 'Proposer une solution',
    envoyerMessage: 'Envoyer',
    clos: 'Ce signalement est réglé : il se lit seulement.',
    envoi: 'Un instant…',
    erreurs: {
      SIGNALEMENT_IMPOSSIBLE: 'Rien n’est encore parti : annulez plutôt la commande.',
      DOSSIER_DEJA_OUVERT: 'Un signalement est déjà ouvert pour cette commande.',
      SIGNALEMENT_CLOS: 'Ce signalement est réglé.',
      PROPOSITION_RESERVEE: 'Seule la boutique propose une solution.',
      RESOLUTION_RESERVEE: 'Seule l’acheteuse dit que c’est réglé.',
      PHOTO_INVALIDE: 'Cette photo ne se lit pas. Choisissez-en une autre.',
    },
    avisEntree: 'Donner mon avis',
    avisDonne: 'Votre avis : {etoiles}',
    avisTitre: 'Votre avis',
    avisNote: 'Votre note',
    avisTaille: 'Comment taille cet article ?',
    tailles: { runs_small: 'Taille petit', true_to_size: 'Conforme', runs_large: 'Taille grand' },
    avisCommentaire: 'Un commentaire (facultatif)',
    avisPublier: 'Publier mon avis',
    avisPied: 'Votre prénom sera affiché, jamais vos coordonnées.',
    avisMerci: 'Merci ! Votre avis est publié sur la vitrine de la boutique.',
    etoilesLu: '{n} étoiles sur 5',
    erreursAvis: {
      AVIS_IMPOSSIBLE: 'Confirmez la réception avant de noter.',
      AVIS_DEJA_LAISSE: 'Vous avez déjà noté cette commande.',
    },
    erreur: 'Une erreur est survenue.',
    horsLigne: 'Pas de connexion.',
    reessayer: 'Réessayer',
  },
  mg: {
    entreeAcheteuse: 'Misy olana',
    entreeSuivi: 'Fitarainana',
    titre: 'Hanambara olana',
    question: 'Inona no nitranga ?',
    motifs: {
      not_received: 'Tsy tonga ny entako',
      damaged: 'Simba ilay entana',
      not_as_described: 'Tsy izay nobaikoiko',
      wrong_size: 'Tsy mety ny habe',
      other: 'Hafa',
    },
    description: 'Hazavao',
    descriptionAide: 'Izay tsy mety, fehezanteny vitsivitsy (10 litera farafahakeliny).',
    ajouterPhoto: '+ Hanampy sary',
    photosAide: 'Manampy be ny sary (4 farafahabetsany).',
    envoyer: 'Alefaso ny fitarainako',
    information:
      'Voarakitra ny fitarainanao ary manisa amin’ny naotin’ny fivarotana raha tsy voavaha.',
    pied: 'Eto no hifanoratanao amin’ny fivarotana.',
    statuts: { open: 'Misokatra', discussing: 'Ifanakalozan-kevitra', resolved: 'Voavaha' },
    compteAcheteuse: 'Manisa amin’ny naotin’ny fivarotana raha tsy voavaha.',
    compteBoutique: 'Manisa amin’ny naotinao raha tsy voavahan’ny mpividy.',
    regleLe: 'Voavaha ny {date}.',
    proposition: 'Tolo-kevitry ny fivarotana',
    parLaBoutique: 'Ny fivarotana no mamerina ny vola, fa tsy JP.',
    cestRegle: 'Voavaha',
    votreMessage: 'Ny hafatrao',
    proposer: 'Hanolotra vahaolana',
    envoyerMessage: 'Alefa',
    clos: 'Voavaha ity fitarainana ity : vakiana fotsiny.',
    envoi: 'Kely monja…',
    erreurs: {
      SIGNALEMENT_IMPOSSIBLE: 'Tsy mbola nalefa : foano ny kaomandy.',
      DOSSIER_DEJA_OUVERT: 'Efa misy fitarainana misokatra.',
      SIGNALEMENT_CLOS: 'Voavaha ity fitarainana ity.',
      PROPOSITION_RESERVEE: 'Ny fivarotana ihany no manolotra.',
      RESOLUTION_RESERVEE: 'Ny mpividy ihany no milaza fa vita.',
      PHOTO_INVALIDE: 'Tsy voavaky ity sary ity. Misafidiana hafa.',
    },
    avisEntree: 'Hanome hevitra',
    avisDonne: 'Ny hevitrao : {etoiles}',
    avisTitre: 'Ny hevitrao',
    avisNote: 'Ny naotinao',
    avisTaille: 'Manao ahoana ny habeny ?',
    tailles: { runs_small: 'Kely loatra', true_to_size: 'Mety tsara', runs_large: 'Lehibe loatra' },
    avisCommentaire: 'Fanamarihana (tsy voatery)',
    avisPublier: 'Avoahy ny hevitro',
    avisPied: 'Ny anaranao ihany no aseho, tsy ny laharanao.',
    avisMerci: 'Misaotra ! Navoaka eo amin’ny fivarotana ny hevitrao.',
    etoilesLu: 'kintana {n} amin’ny 5',
    erreursAvis: {
      AVIS_IMPOSSIBLE: 'Hamarino aloha fa voaray.',
      AVIS_DEJA_LAISSE: 'Efa nanome naoty ianao.',
    },
    erreur: 'Nisy olana.',
    horsLigne: 'Tsy misy tambajotra.',
    reessayer: 'Andramo indray',
  },
};
