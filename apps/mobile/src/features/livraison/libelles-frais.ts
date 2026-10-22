/** F3.5 — la microcopie des frais de livraison. Source : spec F3.5 §6. */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesFrais {
  readonly titre: string;
  readonly entree: string;
  readonly intro: string;
  readonly unJour: string;
  /** « {n} jours » */
  readonly jours: string;
  readonly voirQuartiers: string;
  readonly repliAide: string;
  readonly pasIci: string;
  readonly offerte: string;
  readonly horsBornes: string;
  readonly enregistrer: string;
  readonly enregistrement: string;
  readonly enregistre: string;
  readonly erreur: string;
  readonly horsLigne: string;
  readonly reessayer: string;
  /** Lecteur d'écran : « Frais pour {zone}, en ariary » */
  readonly champ: string;
}

export const LIBELLES_FRAIS: Readonly<Record<ScreenLanguage, LibellesFrais>> = {
  fr: {
    titre: 'Frais de livraison',
    entree: 'Frais de livraison',
    intro: 'Vous livrez par votre moyen ; ces frais s’affichent avant l’achat.',
    unJour: '1 jour',
    jours: '{n} jours',
    voirQuartiers: 'Voir les quartiers',
    repliAide: 'Tout quartier qui n’est pas dans les zones au-dessus.',
    pasIci: 'Laissez vide : vous ne livrez pas dans cette zone.',
    offerte: 'Livraison offerte',
    horsBornes: 'Un montant entier, de 0 à 500 000 Ar',
    enregistrer: 'Enregistrer',
    enregistrement: 'Enregistrement…',
    enregistre: 'Frais enregistrés.',
    erreur: 'Une erreur est survenue.',
    horsLigne: 'Pas de connexion.',
    reessayer: 'Réessayer',
    champ: 'Frais pour {zone}, en ariary',
  },
  mg: {
    titre: 'Saran’ny fandefasana',
    entree: 'Saran’ny fandefasana',
    intro: 'Ianao no mandefa ; hita alohan’ny fividianana ireo sarany ireo.',
    unJour: '1 andro',
    jours: '{n} andro',
    voirQuartiers: 'Jereo ny fokontany',
    repliAide: 'Izay fokontany tsy ao amin’ireo faritra etsy ambony.',
    pasIci: 'Avelao ho foana : tsy mandefa amin’ity faritra ity ianao.',
    offerte: 'Maimaim-poana ny fandefasana',
    horsBornes: 'Isa feno, 0 ka hatramin’ny 500 000 Ar',
    enregistrer: 'Tehirizina',
    enregistrement: 'Eo am-pitehirizana…',
    enregistre: 'Voatahiry ny sarany.',
    erreur: 'Nisy olana.',
    horsLigne: 'Tsy misy fifandraisana.',
    reessayer: 'Andramo indray',
    champ: 'Saran’ny {zone}, amin’ny ariary',
  },
};
