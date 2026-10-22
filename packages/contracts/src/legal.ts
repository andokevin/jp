/**
 * Contrat — les conditions d'utilisation et la confidentialité (F13.7, lot MVP 10)
 *
 * Spec : docs/specs/F13.7-conditions.md. **Une seule source** pour trois
 * lecteurs : l'application affiche ces textes, l'API enregistre la version
 * acceptée, et le travail de purge applique les durées de `RETENTION` — les
 * durées annoncées à la personne sont celles qui s'exécutent, pas une
 * intention.
 *
 * ⚠ Textes à faire relire par un avocat avant l'ouverture au public (A-03).
 * Toute modification de fond change `LEGAL_VERSION` : la nouvelle version est
 * acceptée à la connexion suivante.
 */

/** La version en vigueur, datée (`AAAA-MM-JJ`). */
export const LEGAL_VERSION = '2026-10-22';

/** Où écrire pour exercer ses droits. */
export const LEGAL_CONTACT_EMAIL = 'donnees@jp.mg';

export const LEGAL_DOCUMENTS = ['cgu', 'confidentialite'] as const;
export type LegalDocumentKey = (typeof LEGAL_DOCUMENTS)[number];

export interface LegalSection {
  readonly titre: string;
  readonly paragraphes: readonly string[];
}

export interface LegalDocument {
  readonly titre: string;
  readonly sections: readonly LegalSection[];
}

/**
 * Les durées de conservation, par catégorie. `jours` : purgé par le travail
 * `purge-retention` au-delà de cette durée ; `null` : conservé tant que la
 * finalité dure (dit dans `duree`), jamais purgé par l'âge seul.
 */
export interface Retention {
  readonly cle: 'codes' | 'notifications' | 'usage' | 'commandes' | 'identite' | 'compte';
  readonly categorie: string;
  readonly finalite: string;
  readonly duree: string;
  readonly jours: number | null;
}

export const RETENTION: readonly Retention[] = [
  {
    cle: 'codes',
    categorie: 'Codes de connexion',
    finalite: 'vous connecter',
    duree: '1 jour',
    jours: 1,
  },
  {
    cle: 'notifications',
    categorie: 'Notifications',
    finalite: 'vous tenir informée de vos commandes',
    duree: '180 jours',
    jours: 180,
  },
  {
    cle: 'usage',
    categorie: 'Mesures d’usage',
    finalite: 'améliorer le service',
    duree: '90 jours',
    jours: 90,
  },
  {
    cle: 'commandes',
    categorie: 'Commandes, paiements et factures',
    finalite: 'le suivi des ventes et la comptabilité',
    duree: '10 ans (obligation comptable)',
    jours: null,
  },
  {
    cle: 'identite',
    categorie: 'Pièces d’identité des boutiques',
    finalite: 'vérifier qui vend',
    duree: 'jusqu’à la suppression du compte',
    jours: null,
  },
  {
    cle: 'compte',
    categorie: 'Profil, adresses, messages',
    finalite: 'faire fonctionner votre compte',
    duree: 'jusqu’à la suppression du compte (effacés 30 jours après la demande)',
    jours: null,
  },
];

const conservation = RETENTION.map((r) => `${r.categorie} — pour ${r.finalite} — ${r.duree}.`);

export const CGU: LegalDocument = {
  titre: 'Conditions d’utilisation',
  sections: [
    {
      titre: 'Ce qu’est JP',
      paragraphes: [
        'JP est une place de marché : elle met en relation des boutiques de Madagascar et des acheteuses. Les articles sont vendus par les boutiques, pas par JP.',
        'En créant un compte ou en vous connectant, vous acceptez ces conditions et la politique de confidentialité.',
      ],
    },
    {
      titre: 'Votre compte',
      paragraphes: [
        'Votre compte est lié à votre adresse électronique. Vous êtes responsable de ce qui est fait depuis votre compte ; ne communiquez jamais un code de connexion.',
        'Vous pouvez supprimer votre compte à tout moment depuis l’application. Il est effacé 30 jours après la demande ; les commandes restent conservées pour la comptabilité, sans votre nom.',
      ],
    },
    {
      titre: 'Acheter',
      paragraphes: [
        '« Je prends » réserve l’article pour une durée limitée. La vente est conclue quand le paiement est confirmé.',
        'Le paiement se fait par mobile money, par l’intermédiaire de notre prestataire de paiement. JP reçoit le paiement et le reverse à la boutique une fois la commande reçue.',
        'Le prix affiché, les frais de livraison et le délai annoncé sont ceux de la boutique au moment de l’achat ; ils sont figés dans la commande.',
      ],
    },
    {
      titre: 'Livraison',
      paragraphes: [
        'JP ne transporte pas les colis. La boutique expédie, ou vous convenez avec elle d’un point de remise dans l’application. Chaque étape est indiquée dans votre commande.',
        'Quand vous avez votre colis, confirmez la réception dans l’application : c’est elle qui permet le reversement à la boutique.',
      ],
    },
    {
      titre: 'Un problème avec une commande',
      paragraphes: [
        'Vous pouvez signaler un problème depuis votre commande, photos à l’appui. La boutique vous répond et propose une solution ; c’est elle qui rembourse, le cas échéant.',
        'Tant qu’un signalement est ouvert, l’argent de la commande n’est pas reversé à la boutique.',
        'Vous pouvez laisser un avis sur une commande reçue. Un avis doit porter sur l’achat, sans injure ni information personnelle.',
      ],
    },
    {
      titre: 'Vendre sur JP',
      paragraphes: [
        'Une boutique est vérifiée avant de pouvoir encaisser : identité de la personne et numéro de mobile money. Elle s’engage à vendre des articles conformes à leur description, à expédier dans le délai annoncé et à répondre aux signalements.',
        'JP reverse à la boutique le montant de ses ventes reçues, déduction faite de la commission annoncée.',
        'JP peut retirer un article ou suspendre une boutique qui ne respecte pas ces conditions ou la loi.',
      ],
    },
    {
      titre: 'Responsabilité',
      paragraphes: [
        'Chaque boutique est responsable des articles qu’elle vend. JP est responsable du bon fonctionnement du service et de l’argent qui transite par lui.',
        'Ces conditions sont soumises au droit malgache.',
      ],
    },
    {
      titre: 'Modifications',
      paragraphes: [
        `Version du ${LEGAL_VERSION}. Si ces conditions changent, la nouvelle version vous est présentée à votre prochaine connexion.`,
      ],
    },
  ],
};

export const CONFIDENTIALITE: LegalDocument = {
  titre: 'Confidentialité',
  sections: [
    {
      titre: 'Ce que nous collectons',
      paragraphes: [
        'Votre adresse électronique, votre prénom, et ce que vous choisissez d’ajouter : nom, téléphone, adresses de livraison, préférences.',
        'Vos réservations, commandes, paiements, messages de remise, signalements, photos et avis.',
        'Pour les boutiques : la pièce d’identité et le numéro de mobile money, pour la vérification.',
      ],
    },
    {
      titre: 'Pourquoi',
      paragraphes: [
        'Pour faire fonctionner le service : vous connecter, traiter vos commandes, les paiements et la livraison, régler un problème.',
        'Pour la sécurité : vérifier les boutiques, prévenir la fraude.',
        'Pour respecter nos obligations comptables.',
        'Nous ne vendons pas vos données.',
      ],
    },
    {
      titre: 'Qui les voit',
      paragraphes: [
        'La boutique à qui vous achetez voit votre prénom et l’adresse de livraison de la commande. Votre adresse complète n’apparaît que sur son bordereau.',
        'Nos prestataires, chacun pour sa tâche : le paiement mobile money, l’envoi des courriels, l’hébergement des photos, la vérification d’identité des boutiques.',
      ],
    },
    {
      titre: 'Combien de temps',
      paragraphes: [
        ...conservation,
        'Ces durées sont appliquées automatiquement : au-delà, les données sont effacées.',
      ],
    },
    {
      titre: 'Vos droits',
      paragraphes: [
        'Conformément à la loi n° 2014-038 sur la protection des données à caractère personnel, vous pouvez accéder à vos données, les corriger, vous opposer à un traitement et demander leur effacement.',
        'Vous corrigez votre profil et supprimez votre compte directement dans l’application.',
        `Pour toute autre demande, écrivez à ${LEGAL_CONTACT_EMAIL} depuis l’adresse de votre compte. Nous répondons sous 30 jours.`,
      ],
    },
    {
      titre: 'Modifications',
      paragraphes: [`Version du ${LEGAL_VERSION}.`],
    },
  ],
};

export const DOCUMENTS: Readonly<Record<LegalDocumentKey, LegalDocument>> = {
  cgu: CGU,
  confidentialite: CONFIDENTIALITE,
};
