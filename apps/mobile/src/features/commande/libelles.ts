/**
 * F3.7 — la microcopie de la commande. Source : spec F3.7 §6.
 * Malagasy à relire par l'équipe.
 *
 * **Jamais** « votre argent est gardé par JP » (R-E1, RB12, `D-02`) ni
 * « vous payez directement la boutique » (DP-07 révisé, F4.1).
 */
import type { order } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesCommande {
  readonly titre: string;
  readonly liste: string;
  readonly entree: string;
  readonly numero: string;
  /** Lecteur d'écran : « Commande numéro {numero} » */
  readonly numeroLibelle: string;
  readonly appuiLong: string;
  readonly statuts: Readonly<Record<order.OrderStatus, string>>;
  readonly verifiee: string;
  readonly sousTotal: string;
  readonly livraison: string;
  readonly offerte: string;
  readonly total: string;
  readonly paiementBientot: string;
  /** F4.1 — le paiement par Papi. */
  readonly payer: string;
  readonly reprendrePaiement: string;
  readonly payerANouveau: string;
  readonly paiementPapi: string;
  readonly enConfirmation: string;
  readonly refuse: string;
  readonly lienExpire: string;
  readonly paiementRecu: string;
  readonly rembourse: string;
  readonly paiementIndisponible: string;
  readonly reservationExpiree: string;
  /** Lot P — MVola dans l'application (C4M). */
  readonly payerMvola: string;
  readonly mvolaTitre: string;
  readonly mvolaNumero: string;
  readonly mvolaExemple: string;
  readonly mvolaAide: string;
  readonly mvolaEnvoyer: string;
  readonly mvolaNumeroInvalide: string;
  readonly mvolaAnnuler: string;
  readonly confirmerTelephone: string;
  /** F3.8 — l'acheteuse annule. */
  readonly annuler: string;
  readonly annulerTitre: string;
  readonly annulerAvantPaiement: string;
  readonly annulerApresPaiement: string;
  readonly motifTitre: string;
  readonly motifs: Readonly<Record<order.BuyerCancelReason, string>>;
  readonly confirmerAnnulation: string;
  readonly garder: string;
  readonly annuleeParVous: string;
  readonly annuleeParBoutique: string;
  readonly annuleeParAcheteuse: string;
  readonly rembourseeBoutique: string;
  readonly rembourseeTexte: string;
  readonly dejaExpediee: string;
  /** F3.14 — la pastille d'origine dans la file de la boutique. */
  readonly origines: Readonly<Record<order.Order['origin'], string>>;
  /** F3.9 — la boutique annule. */
  readonly recues: string;
  readonly recuesVide: string;
  readonly compteAnnulations: string;
  readonly avertissementScore: string;
  readonly annulerRembourser: string;
  readonly consequenceBoutique: string;
  readonly motifObligatoire: string;
  readonly motifsBoutique: Readonly<Record<order.ShopCancelReason, string>>;
  readonly precisez: string;
  /** F5.2 — la frise et ses gestes. */
  readonly suivi: string;
  readonly etapes: Readonly<Record<order.TimelineStepStatus, string>>;
  readonly parVous: string;
  readonly parBoutique: string;
  readonly parAcheteuse: string;
  readonly jaiRecu: string;
  readonly actions: Readonly<Record<'preparing' | 'shipped' | 'delivered', string>>;
  readonly moyenTitre: string;
  readonly moyens: Readonly<Record<order.ShippingMethod, string>>;
  readonly avertissementExpedition: string;
  readonly moisCourts: readonly string[];
  /** F5.9 (RD-4) — « Livraison annoncée vers le {date} » */
  readonly livraisonAnnoncee: string;
  /** F5.1 — le bordereau. */
  readonly bordereau: string;
  readonly bordereauEntree: string;
  readonly recopier: string;
  readonly pour: string;
  readonly telephone: string;
  readonly verifieSms: string;
  readonly nonVerifieSms: string;
  readonly sansTelephone: string;
  readonly adresse: string;
  readonly sansAdresse: string;
  readonly pieces: string;
  readonly noteAcheteuse: string;
  readonly moyenDeclare: string;
  /** F5.11 — le fil de remise. */
  readonly remise: string;
  readonly remiseEntree: string;
  readonly remiseAucun: string;
  readonly remiseProposePar: string;
  readonly remiseProposeParVous: string;
  readonly remiseConvenu: string;
  readonly remiseConvenuBordereau: string;
  readonly remiseAccord: string;
  readonly remiseAutre: string;
  readonly remiseProposer: string;
  readonly remiseLieu: string;
  readonly remiseLieuAide: string;
  readonly remiseJour: string;
  readonly remiseHeure: string;
  readonly aujourdhui: string;
  readonly demain: string;
  readonly joursCourts: readonly string[];
  readonly remiseMessage: string;
  readonly remiseEnvoyer: string;
  readonly remiseVide: string;
  readonly remiseFerme: string;
  readonly remiseActualiser: string;
  readonly laBoutique: string;
  readonly lAcheteuse: string;
  readonly remiseErreurs: Readonly<
    Record<'FIL_FERME' | 'POINT_CONVENU' | 'PROPOSITION_CHANGEE' | 'MOMENT_HORS_DELAI', string>
  >;
  readonly vide: string;
  readonly commander: string;
  readonly envoi: string;
  readonly erreur: string;
  readonly horsLigne: string;
  readonly reessayer: string;
}

export const LIBELLES_COMMANDE: Readonly<Record<ScreenLanguage, LibellesCommande>> = {
  fr: {
    titre: 'Ma commande',
    liste: 'Mes commandes',
    entree: 'Mes commandes',
    numero: 'Commande',
    numeroLibelle: 'Commande numéro {numero}',
    appuiLong:
      'Appui long sur le numéro pour le copier. Donnez-le à la boutique en cas de question.',
    statuts: {
      draft: 'Brouillon',
      awaiting_payment: 'En attente de paiement',
      paid: 'Payée',
      awaiting_threshold: 'En attente du seuil',
      preparing: 'En préparation',
      shipped: 'Expédiée',
      delivered: 'Livrée',
      confirmed: 'Reçue',
      cancelled: 'Annulée',
      refunded: 'Remboursée',
    },
    verifiee: 'Boutique vérifiée — identité et compte Mobile Money contrôlés par JP.',
    sousTotal: 'Sous-total',
    livraison: 'Livraison',
    offerte: 'Offerte',
    total: 'Total',
    paiementBientot: 'Le paiement Mobile Money s’ouvre à l’étape suivante.',
    payer: 'Payer · {montant} Ar',
    reprendrePaiement: 'Reprendre le paiement',
    payerANouveau: 'Payer à nouveau',
    paiementPapi:
      'Vous payez sur la page sécurisée de Papi : MVola, Orange Money, Airtel Money ou carte.',
    enConfirmation: 'Paiement en cours de confirmation…',
    refuse: 'Paiement refusé : {motif}. Vous pouvez réessayer.',
    lienExpire: 'Le lien de paiement a expiré.',
    paiementRecu: 'Paiement reçu. La boutique prépare votre commande.',
    rembourse: 'Article épuisé avant la confirmation : JP vous rembourse.',
    paiementIndisponible: 'Le paiement est indisponible pour l’instant. Réessayez bientôt.',
    reservationExpiree: 'Votre réservation a expiré. Recommandez depuis le panier.',
    payerMvola: 'Payer avec MVola dans l’application',
    mvolaTitre: 'Payer avec MVola',
    mvolaNumero: 'Votre numéro MVola',
    mvolaExemple: '034 12 345 67',
    mvolaAide:
      'Une demande de paiement arrive sur ce téléphone : confirmez-la avec votre code secret MVola.',
    mvolaEnvoyer: 'Envoyer la demande',
    mvolaNumeroInvalide: 'Un numéro MVola commence par 034 ou 038.',
    mvolaAnnuler: 'Annuler',
    confirmerTelephone:
      'Confirmez le paiement sur votre téléphone avec votre code secret MVola. Cette page se met à jour toute seule.',
    annuler: 'Annuler la commande',
    annulerTitre: 'Annuler cette commande ?',
    annulerAvantPaiement: 'Rien n’a été payé. L’article retournera en vente.',
    annulerApresPaiement: 'JP vous rembourse {montant} Ar. L’article retournera en vente.',
    motifTitre: 'Pourquoi ? (facultatif)',
    motifs: {
      plus_besoin: 'Je n’en ai plus besoin',
      erreur_taille: 'Erreur de taille',
      trop_long: 'Trop long',
      autre: 'Autre',
    },
    confirmerAnnulation: 'Annuler ma commande',
    garder: 'Garder ma commande',
    annuleeParVous: 'Vous avez annulé cette commande.',
    annuleeParBoutique: 'La boutique a annulé cette commande.',
    annuleeParAcheteuse: 'L’acheteuse a annulé cette commande.',
    rembourseeBoutique: 'JP rembourse {montant} Ar à l’acheteuse.',
    rembourseeTexte: 'JP vous rembourse {montant} Ar.',
    dejaExpediee: 'Déjà expédiée : l’annulation n’est plus possible.',
    origines: {
      direct: 'Direct',
      catalogue: 'Catalogue',
      clip: 'Clip',
      story: 'Story',
      event: 'Événement',
    },
    recues: 'Commandes reçues',
    recuesVide: 'Aucune commande payée pour l’instant.',
    compteAnnulations: 'Vous avez annulé {n} commande(s) sur {m} ces 30 derniers jours.',
    avertissementScore: 'Les annulations répétées font baisser votre score de confiance.',
    annulerRembourser: 'Annuler et rembourser {montant} Ar',
    consequenceBoutique:
      'L’acheteuse est remboursée de {montant} Ar par JP ; l’article retourne en vente.',
    motifObligatoire: 'Motif (obligatoire)',
    motifsBoutique: {
      stock_epuise: 'Stock épuisé',
      article_abime: 'Article abîmé',
      erreur_prix: 'Erreur de prix',
      autre: 'Autre',
    },
    precisez: 'Précisez le motif',
    suivi: 'Suivi',
    etapes: {
      paid: 'Payée',
      preparing: 'En préparation',
      shipped: 'Expédiée',
      delivered: 'Livrée',
      confirmed: 'Reçue',
    },
    parVous: 'par vous',
    parBoutique: 'par {boutique}',
    parAcheteuse: 'par l’acheteuse',
    jaiRecu: 'J’ai reçu mon colis',
    actions: {
      preparing: 'Commencer la préparation',
      shipped: 'Marquer expédiée',
      delivered: 'Marquer livrée',
    },
    moyenTitre: 'Comment part le colis ? (facultatif)',
    moyens: { coursier: 'Coursier', transporteur: 'Transporteur', main_propre: 'Main propre' },
    avertissementExpedition:
      'Déclarez « Expédiée » seulement quand le colis est parti : l’acheteuse est prévenue.',
    bordereau: 'Bordereau',
    bordereauEntree: 'Bordereau de préparation',
    recopier: 'Recopiez le numéro en gros sur le colis.',
    pour: 'Pour',
    telephone: 'Téléphone',
    verifieSms: 'vérifié par SMS',
    nonVerifieSms: 'non vérifié',
    sansTelephone: 'Pas de numéro',
    adresse: 'Adresse',
    sansAdresse: 'Pas d’adresse : convenez du point de remise avec l’acheteuse.',
    pieces: '{n} pièce(s) dans le colis',
    noteAcheteuse: 'Note de l’acheteuse',
    moyenDeclare: 'Moyen déclaré',
    livraisonAnnoncee: 'Livraison annoncée vers le {date}',
    remise: 'Point de remise',
    remiseEntree: 'Point de remise',
    remiseAucun: 'Aucun lieu proposé pour l’instant.',
    remiseProposePar: 'Proposé par {nom}.',
    remiseProposeParVous: 'Vous l’avez proposé : {nom} doit accepter.',
    remiseConvenu: 'Convenu le {date}.',
    remiseConvenuBordereau: 'Point de remise convenu',
    remiseAccord: 'Nous sommes d’accord',
    remiseAutre: 'Proposer autre chose',
    remiseProposer: 'Proposer',
    remiseLieu: 'Lieu',
    remiseLieuAide: 'Quartier et repères',
    remiseJour: 'Jour',
    remiseHeure: 'Heure',
    aujourdhui: 'Aujourd’hui',
    demain: 'Demain',
    joursCourts: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
    remiseMessage: 'Votre message',
    remiseEnvoyer: 'Envoyer',
    remiseVide: 'Aucun message pour l’instant.',
    remiseFerme: 'Ce fil est clos : il se lit seulement.',
    remiseActualiser: 'Actualiser',
    laBoutique: 'la boutique',
    lAcheteuse: 'l’acheteuse',
    remiseErreurs: {
      FIL_FERME: 'Ce fil est clos : il se lit seulement.',
      POINT_CONVENU: 'Le point est déjà convenu.',
      PROPOSITION_CHANGEE: 'La proposition vient de changer : relisez-la.',
      MOMENT_HORS_DELAI: 'Choisissez un moment à venir, dans les 60 jours.',
    },
    moisCourts: [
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
    vide: 'Aucune commande pour l’instant.',
    commander: 'Commander · {montant} Ar',
    envoi: 'Un instant…',
    erreur: 'Une erreur est survenue.',
    horsLigne: 'Pas de connexion.',
    reessayer: 'Réessayer',
  },
  mg: {
    titre: 'Ny kaomandiko',
    liste: 'Ireo kaomandiko',
    entree: 'Ireo kaomandiko',
    numero: 'Kaomandy',
    numeroLibelle: 'Kaomandy laharana {numero}',
    appuiLong: 'Tsindrio ela ny laharana raha hadika. Omeo ny fivarotana raha misy fanontaniana.',
    statuts: {
      draft: 'Drafitra',
      awaiting_payment: 'Miandry fandoavana',
      paid: 'Voaloa',
      awaiting_threshold: 'Miandry ny fetra',
      preparing: 'Am-panomanana',
      shipped: 'Nalefa',
      delivered: 'Tonga',
      confirmed: 'Voaray',
      cancelled: 'Nofoanana',
      refunded: 'Naverina ny vola',
    },
    verifiee: 'Fivarotana voamarina — ny mombamomba sy ny kaonty Mobile Money dia nojeren’ny JP.',
    sousTotal: 'Vidiny',
    livraison: 'Fandefasana',
    offerte: 'Maimaim-poana',
    total: 'Totaliny',
    paiementBientot: 'Amin’ny dingana manaraka no misokatra ny fandoavana Mobile Money.',
    payer: 'Handoa · {montant} Ar',
    reprendrePaiement: 'Hanohy ny fandoavana',
    payerANouveau: 'Handoa indray',
    paiementPapi:
      'Amin’ny pejy azo antoka an’i Papi no andoavanao : MVola, Orange Money, Airtel Money na karatra.',
    enConfirmation: 'Hamafisina ny fandoavana…',
    refuse: 'Nolavina ny fandoavana : {motif}. Afaka manandrana indray ianao.',
    lienExpire: 'Tapitra ny rohy fandoavana.',
    paiementRecu: 'Voaray ny vola. Manomana ny kaomandinao ny fivarotana.',
    rembourse: 'Lany ny entana talohan’ny fanamafisana : averin’i JP ny volanao.',
    paiementIndisponible: 'Tsy azo andoavana aloha. Andramo indray afaka kelikely.',
    reservationExpiree: 'Lany ny fitahirizana. Avereno kaomandy avy ao amin’ny harona.',
    payerMvola: 'Handoa amin’ny MVola ato amin’ny fampiharana',
    mvolaTitre: 'Handoa amin’ny MVola',
    mvolaNumero: 'Ny laharana MVola-nao',
    mvolaExemple: '034 12 345 67',
    mvolaAide:
      'Hisy fangatahana fandoavana ho tonga amin’ity finday ity : hamafiso amin’ny kaody miafina MVola.',
    mvolaEnvoyer: 'Alefaso ny fangatahana',
    mvolaNumeroInvalide: 'Manomboka amin’ny 034 na 038 ny laharana MVola.',
    mvolaAnnuler: 'Aoka ihany',
    confirmerTelephone:
      'Hamafiso ny fandoavana amin’ny findainao amin’ny kaody miafina MVola. Mihavaozina ho azy ity pejy ity.',
    annuler: 'Hanafoana ny kaomandy',
    annulerTitre: 'Hofoanana ve ity kaomandy ity ?',
    annulerAvantPaiement: 'Tsy mbola nisy vola naloa. Hamidy indray ny entana.',
    annulerApresPaiement: 'Averin’i JP aminao ny {montant} Ar. Hamidy indray ny entana.',
    motifTitre: 'Nahoana ? (tsy voatery)',
    motifs: {
      plus_besoin: 'Tsy ilaiko intsony',
      erreur_taille: 'Diso habe',
      trop_long: 'Ela loatra',
      autre: 'Hafa',
    },
    confirmerAnnulation: 'Hofoanana ny kaomandiko',
    garder: 'Hotazonina ny kaomandiko',
    annuleeParVous: 'Nofoananao ity kaomandy ity.',
    annuleeParBoutique: 'Nofoanan’ny fivarotana ity kaomandy ity.',
    annuleeParAcheteuse: 'Nofoanan’ny mpividy ity kaomandy ity.',
    rembourseeBoutique: 'Averin’i JP amin’ny mpividy ny {montant} Ar.',
    rembourseeTexte: 'Averin’i JP aminao ny {montant} Ar.',
    dejaExpediee: 'Efa nalefa : tsy azo foanana intsony.',
    origines: {
      direct: 'Mivantana',
      catalogue: 'Katalaogy',
      clip: 'Clip',
      story: 'Story',
      event: 'Hetsika',
    },
    recues: 'Kaomandy voaray',
    recuesVide: 'Mbola tsy misy kaomandy voaloa.',
    compteAnnulations: 'Kaomandy {n} tamin’ny {m} no nofoananao tao anatin’ny 30 andro.',
    avertissementScore: 'Mampihena ny isa fitokisana anao ny fanafoanana matetika.',
    annulerRembourser: 'Hofoanana sy haverina ny {montant} Ar',
    consequenceBoutique: 'Averin’i JP amin’ny mpividy ny {montant} Ar ; hamidy indray ny entana.',
    motifObligatoire: 'Antony (tsy maintsy)',
    motifsBoutique: {
      stock_epuise: 'Lany ny entana',
      article_abime: 'Simba ny entana',
      erreur_prix: 'Diso vidiny',
      autre: 'Hafa',
    },
    precisez: 'Lazao ny antony',
    suivi: 'Fanaraha-maso',
    etapes: {
      paid: 'Voaloa',
      preparing: 'Am-panomanana',
      shipped: 'Nalefa',
      delivered: 'Tonga',
      confirmed: 'Voaray',
    },
    parVous: 'nataonao',
    parBoutique: 'nataon’i {boutique}',
    parAcheteuse: 'nataon’ny mpividy',
    jaiRecu: 'Voarako ny entana',
    actions: {
      preparing: 'Hanomboka hanomana',
      shipped: 'Lazaina fa nalefa',
      delivered: 'Lazaina fa tonga',
    },
    moyenTitre: 'Ahoana no handefasana azy ? (tsy voatery)',
    moyens: {
      coursier: 'Mpitondra entana',
      transporteur: 'Fiara fitaterana',
      main_propre: 'Atolotra mivantana',
    },
    avertissementExpedition:
      'Lazao hoe « Nalefa » rehefa lasa tokoa ny entana : ampahafantarina ny mpividy.',
    bordereau: 'Taratasy fandefasana',
    bordereauEntree: 'Taratasy fanomanana',
    recopier: 'Soraty lehibe eo amin’ny entana ny laharana.',
    pour: 'Ho an’i',
    telephone: 'Finday',
    verifieSms: 'voamarina tamin’ny SMS',
    nonVerifieSms: 'tsy voamarina',
    sansTelephone: 'Tsy misy laharana',
    adresse: 'Adiresy',
    sansAdresse: 'Tsy misy adiresy : ifanaraha amin’ny mpividy ny toerana handraisana.',
    pieces: 'Entana {n} ao anaty fonosana',
    noteAcheteuse: 'Hafatry ny mpividy',
    moyenDeclare: 'Fomba nambara',
    livraisonAnnoncee: 'Tonga eo ho eo amin’ny {date}',
    remise: 'Toerana fifanaterana',
    remiseEntree: 'Toerana fifanaterana',
    remiseAucun: 'Mbola tsy misy toerana natolotra.',
    remiseProposePar: 'Natolotr’i {nom}.',
    remiseProposeParVous: 'Ianao no nanolotra : {nom} no manaiky.',
    remiseConvenu: 'Nifanarahana ny {date}.',
    remiseConvenuBordereau: 'Toerana nifanarahana',
    remiseAccord: 'Manaiky izahay',
    remiseAutre: 'Hanolotra hafa',
    remiseProposer: 'Atolory',
    remiseLieu: 'Toerana',
    remiseLieuAide: 'Fokontany sy marika',
    remiseJour: 'Andro',
    remiseHeure: 'Ora',
    aujourdhui: 'Androany',
    demain: 'Rahampitso',
    joursCourts: ['alah.', 'alats.', 'tal.', 'alar.', 'alak.', 'zom.', 'asab.'],
    remiseMessage: 'Ny hafatrao',
    remiseEnvoyer: 'Alefa',
    remiseVide: 'Mbola tsy misy hafatra.',
    remiseFerme: 'Mihidy ity resaka ity : vakiana fotsiny.',
    remiseActualiser: 'Havaozina',
    laBoutique: 'ny fivarotana',
    lAcheteuse: 'ny mpividy',
    remiseErreurs: {
      FIL_FERME: 'Mihidy ity resaka ity : vakiana fotsiny.',
      POINT_CONVENU: 'Efa nifanarahana ny toerana.',
      PROPOSITION_CHANGEE: 'Niova ny tolo-kevitra : vakio indray.',
      MOMENT_HORS_DELAI: 'Misafidiana fotoana ao anatin’ny 60 andro.',
    },
    moisCourts: [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'Mey',
      'Jon',
      'Jol',
      'Aog',
      'Sep',
      'Okt',
      'Nov',
      'Des',
    ],
    vide: 'Mbola tsy misy kaomandy.',
    commander: 'Hanao kaomandy · {montant} Ar',
    envoi: 'Kely monja…',
    erreur: 'Nisy olana.',
    horsLigne: 'Tsy misy fifandraisana.',
    reessayer: 'Andramo indray',
  },
};
