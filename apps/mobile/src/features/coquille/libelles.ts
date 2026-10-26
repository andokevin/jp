/**
 * La coquille connectée — les libellés des onglets, de l'accueil et de « Moi ».
 *
 * Les entrées de « Moi » qui mènent à un écran existant gardent le libellé de
 * cet écran (voir `EcranMoi`) : le mot sur lequel on appuie est le titre de ce
 * qu'on ouvre. Seuls les mots nouveaux sont ici.
 */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesCoquille {
  readonly onglets: {
    readonly accueil: string;
    readonly panier: string;
    readonly commandes: string;
    readonly moi: string;
  };
  readonly bonjour: string;
  readonly sousTitre: string;
  /** « {n} » : le nombre d'articles réservés. */
  readonly panierEnCours: string;
  readonly panierEnCoursUn: string;
  readonly panierEnCoursAide: string;
  readonly voirPanier: string;
  readonly decouvrirTitre: string;
  readonly decouvrirVide: string;
  /** Lecteur d'écran — « {n} » : les notifications non lues. */
  readonly notificationsA11y: string;
  readonly sections: {
    readonly achats: string;
    readonly compte: string;
    readonly vendre: string;
    readonly preferences: string;
    readonly informations: string;
  };
  readonly vendreSurJp: string;
  readonly vendreAide: string;
  readonly seDeconnecter: string;
  readonly deconnexionTitre: string;
  readonly deconnexionTexte: string;
  readonly deconnexionConfirmer: string;
  readonly annuler: string;
}

export const LIBELLES_COQUILLE: Readonly<Record<ScreenLanguage, LibellesCoquille>> = {
  fr: {
    onglets: { accueil: 'Accueil', panier: 'Panier', commandes: 'Commandes', moi: 'Moi' },
    bonjour: 'Bonjour',
    sousTitre: 'Les boutiques vérifiées de Madagascar, au même endroit.',
    panierEnCours: '{n} articles réservés',
    panierEnCoursUn: '1 article réservé',
    panierEnCoursAide: 'Payez avant la fin de la réservation pour les garder.',
    voirPanier: 'Voir mon panier',
    decouvrirTitre: 'Découvrir',
    decouvrirVide: 'Les boutiques et leurs nouveautés s’afficheront ici.',
    notificationsA11y: 'Notifications, {n} non lues',
    sections: {
      achats: 'Mes achats',
      compte: 'Mon compte',
      vendre: 'Vendre',
      preferences: 'Préférences',
      informations: 'Informations',
    },
    vendreSurJp: 'Vendre sur JP',
    vendreAide: 'Ouvrir ma boutique, gérer mes articles et mes ventes',
    seDeconnecter: 'Se déconnecter',
    deconnexionTitre: 'Se déconnecter de cet appareil ?',
    deconnexionTexte:
      'Votre panier et vos commandes restent sur votre compte. Pour revenir, un code vous sera envoyé par email.',
    deconnexionConfirmer: 'Se déconnecter',
    annuler: 'Annuler',
  },
  mg: {
    onglets: { accueil: 'Fandraisana', panier: 'Harona', commandes: 'Kaomandy', moi: 'Izaho' },
    bonjour: 'Manao ahoana',
    sousTitre: 'Ireo fivarotana voamarina eto Madagasikara, eto amin’ny toerana iray.',
    panierEnCours: 'Entana {n} voatahiry',
    panierEnCoursUn: 'Entana 1 voatahiry',
    panierEnCoursAide: 'Aloavy alohan’ny hiafaran’ny fotoana fitahirizana mba tsy ho very.',
    voirPanier: 'Jereo ny harona',
    decouvrirTitre: 'Hitady',
    decouvrirVide: 'Eto no hiseho ireo fivarotana sy ny vaovao ao aminy.',
    notificationsA11y: 'Fampahafantarana, {n} tsy mbola novakiana',
    sections: {
      achats: 'Ny fividianako',
      compte: 'Ny kaontiko',
      vendre: 'Hivarotra',
      preferences: 'Safidy',
      informations: 'Fampahalalana',
    },
    vendreSurJp: 'Hivarotra amin’ny JP',
    vendreAide: 'Hanokatra ny fivarotako, hitantana ny entana sy ny varotra',
    seDeconnecter: 'Hivoaka',
    deconnexionTitre: 'Hivoaka amin’ity fitaovana ity?',
    deconnexionTexte:
      'Mijanona ao amin’ny kaontinao ny harona sy ny kaomandinao. Raha hiverina ianao dia hisy kaody alefa amin’ny mailaka.',
    deconnexionConfirmer: 'Hivoaka',
    annuler: 'Aoka ihany',
  },
};
