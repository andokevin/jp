/**
 * F3.1 / F3.2 — la microcopie du panier. Source : spec F3.1 §6.
 * Malagasy à relire par l'équipe.
 */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesPanier {
  readonly titre: string;
  /** « Mon panier ({n}) » */
  readonly titreCompte: string;
  readonly entree: string;
  readonly vide: string;
  readonly livrerA: string;
  readonly changer: string;
  readonly adresseSansNom: string;
  readonly ajouterAdresse: string;
  readonly choisirAdresse: string;
  readonly livraison: string;
  readonly offerte: string;
  readonly unJour: string;
  /** « {n} jours » */
  readonly jours: string;
  /** « Ne livre pas ici ({zone}) » */
  readonly nonLivrable: string;
  /** F5.9 (RD-3) — « Livré vers le {date} » */
  readonly livreVers: string;
  /** « préparation {p} j + transport {t} j » */
  readonly decomposition: string;
  readonly delaiAnnonceBoutique: string;
  readonly delaiInconnu: string;
  readonly moisCourts: readonly string[];
  readonly aChoisir: string;
  readonly sousTotal: string;
  readonly totalBoutique: string;
  readonly total: string;
  readonly verifiee: string;
  readonly unPaiement: string;
  /** « {n} paiements à confirmer, un par boutique. » */
  readonly paiements: string;
  readonly retirer: string;
  /** Lecteur d'écran : « Retirer {article} du panier » */
  readonly retirerLibelle: string;
  readonly enPaiement: string;
  /** « La réservation de « {article} » a expiré. » */
  readonly expiree: string;
  readonly reprendre: string;
  /** Lecteur d'écran : le « ✕ » qui efface le bandeau d'expiration. */
  readonly masquer: string;
  readonly motifSansAdresse: string;
  readonly motifNonLivrable: string;
  /** « Payer {montant} Ar » */
  readonly payer: string;
  /** F3.7 — « Commander · {montant} Ar », une commande par boutique. */
  readonly commander: string;
  readonly erreur: string;
  readonly horsLigne: string;
  readonly reessayer: string;
  /** Revue UX V2 — « Retirer {article} ? » : la réservation est rendue, d'autres peuvent la prendre. */
  readonly retirerTitre: string;
  readonly retirerTexte: string;
  readonly garder: string;
  /** Revue UX V2 — le panier vide mène quelque part. */
  readonly decouvrir: string;
  /** Lecteur d'écran : la vignette ouvre la fiche. « Voir {article} » */
  readonly voirArticle: string;
}

export const LIBELLES_PANIER: Readonly<Record<ScreenLanguage, LibellesPanier>> = {
  fr: {
    titre: 'Mon panier',
    titreCompte: 'Mon panier ({n})',
    entree: 'Mon panier',
    vide: 'Votre panier est vide. Un article pris avec « Je prends » apparaît ici le temps de sa réservation.',
    livrerA: 'Livrer à',
    changer: 'Changer',
    adresseSansNom: 'Adresse',
    ajouterAdresse: 'Ajouter une adresse',
    choisirAdresse: 'Choisissez une adresse pour voir les frais de livraison.',
    livraison: 'Livraison',
    offerte: 'Livraison offerte',
    unJour: '1 jour',
    jours: '{n} jours',
    nonLivrable: 'Ne livre pas ici ({zone})',
    livreVers: 'Livré vers le {date}',
    decomposition: 'préparation {p} j + transport {t} j',
    delaiAnnonceBoutique: 'délai annoncé par la boutique',
    delaiInconnu: 'Délai d’expédition pas encore connu',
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
    aChoisir: 'à choisir',
    sousTotal: 'Sous-total',
    totalBoutique: 'Total boutique',
    total: 'Total',
    verifiee: 'Vérifiée',
    unPaiement: 'Un seul paiement à confirmer.',
    paiements: '{n} paiements à confirmer, un par boutique.',
    retirer: 'Retirer',
    retirerLibelle: 'Retirer {article} du panier',
    enPaiement: 'Paiement en cours',
    expiree: 'La réservation de « {article} » a expiré.',
    reprendre: 'Reprendre',
    masquer: 'Masquer ce message',
    motifSansAdresse: 'Choisissez une adresse de livraison pour connaître le total.',
    motifNonLivrable:
      'Une boutique ne livre pas à cette adresse : retirez ses articles ou changez d’adresse.',
    payer: 'Payer {montant} Ar',
    commander: 'Commander · {montant} Ar',
    erreur: 'Une erreur est survenue.',
    horsLigne: 'Pas de connexion.',
    reessayer: 'Réessayer',
    retirerTitre: 'Retirer « {article} » ?',
    retirerTexte:
      'La réservation est rendue : l’article redevient disponible pour les autres clientes, et il peut partir.',
    garder: 'Garder',
    decouvrir: 'Découvrir des articles',
    voirArticle: 'Voir {article}',
  },
  mg: {
    titre: 'Ny harona',
    titreCompte: 'Ny harona ({n})',
    entree: 'Ny harona',
    vide: 'Foana ny harona. Eto no hiseho izay noraisinao tamin’ny « Raisiko » mandritra ny fotoana voatahiry.',
    livrerA: 'Alefa any',
    changer: 'Ovay',
    adresseSansNom: 'Adiresy',
    ajouterAdresse: 'Hanampy adiresy',
    choisirAdresse: 'Mifidiana adiresy hahitana ny saran’ny fandefasana.',
    livraison: 'Fandefasana',
    offerte: 'Maimaim-poana ny fandefasana',
    unJour: '1 andro',
    jours: '{n} andro',
    nonLivrable: 'Tsy mandefa eto ({zone})',
    livreVers: 'Tonga eo ho eo amin’ny {date}',
    decomposition: 'fanomanana {p} andro + dia {t} andro',
    delaiAnnonceBoutique: 'araka ny fivarotana',
    delaiInconnu: 'Mbola tsy fantatra ny faharetan’ny fandefasana',
    moisCourts: [
      'jan.',
      'feb.',
      'mar.',
      'apr.',
      'mey',
      'jona',
      'jol.',
      'aog.',
      'sep.',
      'okt.',
      'nov.',
      'des.',
    ],
    aChoisir: 'mbola hofidiana',
    sousTotal: 'Vidiny',
    totalBoutique: 'Totalin’ny fivarotana',
    total: 'Totaliny',
    verifiee: 'Voamarina',
    unPaiement: 'Fandoavana iray no hamafisina.',
    paiements: 'Fandoavana {n} no hamafisina, iray isaky ny fivarotana.',
    retirer: 'Esory',
    retirerLibelle: 'Esory ao amin’ny harona ny {article}',
    enPaiement: 'Eo am-pandoavana',
    expiree: 'Tapitra ny fitahirizana ny « {article} ».',
    reprendre: 'Avereno',
    masquer: 'Afeno ity hafatra ity',
    motifSansAdresse: 'Mifidiana adiresy fandefasana hahafantarana ny totaliny.',
    motifNonLivrable:
      'Misy fivarotana tsy mandefa amin’ity adiresy ity : esory ny entany na ovay ny adiresy.',
    payer: 'Handoa {montant} Ar',
    commander: 'Hanao kaomandy · {montant} Ar',
    erreur: 'Nisy olana.',
    horsLigne: 'Tsy misy fifandraisana.',
    reessayer: 'Andramo indray',
    retirerTitre: 'Hesorina ny « {article} » ?',
    retirerTexte:
      'Averina ny fitahirizana : afaka mividy azy ny mpividy hafa, ary mety ho lany izy.',
    garder: 'Tazomy',
    decouvrir: 'Hijery entana',
    voirArticle: 'Jereo ny {article}',
  },
};
