/** F3.3 — la microcopie du carnet d'adresses. Source : `docs/design/F3.3-adresses.md` §3. */
import type { address } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesAdresses {
  readonly titre: string;
  readonly entree: string;
  readonly ajouter: string;
  readonly nouvelle: string;
  readonly modifierTitre: string;
  readonly modifier: string;
  readonly vide: string;
  /** « {n} adresses sur {max} » */
  readonly compte: string;
  /** Revue — « 1 adresse sur {max} » : le singulier. */
  readonly compteUn: string;
  /** « {max} adresses sur {max} — … » */
  readonly plein: string;
  readonly nom: string;
  readonly maison: string;
  readonly travail: string;
  readonly autre: string;
  readonly nomLibre: string;
  readonly quartier: string;
  readonly reperes: string;
  readonly reperesExemple: string;
  readonly reperesAide: string;
  readonly numero: string;
  readonly numeroAide: string;
  readonly enregistrer: string;
  readonly supprimer: string;
  /** « Supprimer « {nom} » ? » */
  readonly confirmer: string;
  readonly confirmerOui: string;
  readonly annuler: string;
  readonly erreurs: Readonly<Record<address.ChampAdresse, string>>;
  readonly erreur: string;
  readonly horsLigne: string;
  readonly reessayer: string;
}

export const LIBELLES_ADRESSES: Readonly<Record<ScreenLanguage, LibellesAdresses>> = {
  fr: {
    titre: 'Mes adresses',
    entree: 'Mes adresses de livraison',
    ajouter: 'Ajouter une adresse',
    nouvelle: 'Nouvelle adresse',
    modifierTitre: 'Modifier l’adresse',
    modifier: 'Modifier',
    vide: 'Aucune adresse pour l’instant. La boutique lira ce que vous écrivez ici pour vous livrer.',
    compte: '{n} adresses sur {max}',
    compteUn: '1 adresse sur {max}',
    plein: '{max} adresses sur {max} — supprimez-en une pour en ajouter.',
    nom: 'NOM DE CETTE ADRESSE',
    maison: 'Maison',
    travail: 'Travail',
    autre: 'Autre',
    nomLibre: 'Chez maman, Boutique…',
    quartier: 'QUARTIER',
    reperes: 'REPÈRES',
    reperesExemple: 'Près de l’épicerie Tsara, portail bleu',
    reperesAide: 'Décrivez comment vous trouver — c’est ce que la boutique lira.',
    numero: 'NUMÉRO DU DESTINATAIRE (facultatif)',
    numeroAide: 'Pas forcément le vôtre : celui qui recevra le colis.',
    enregistrer: 'Enregistrer',
    supprimer: 'Supprimer cette adresse',
    confirmer: 'Supprimer « {nom} » ?',
    confirmerOui: 'Supprimer',
    annuler: 'Annuler',
    erreurs: {
      label: 'Entre 1 et 30 caractères',
      neighborhood: 'Entre 2 et 80 caractères',
      landmarks: '300 caractères au plus',
      recipientPhone: 'Un numéro mobile malgache (032 à 039)',
    },
    erreur: 'Une erreur est survenue.',
    horsLigne: 'Pas de connexion.',
    reessayer: 'Réessayer',
  },
  mg: {
    titre: 'Ny adiresiko',
    entree: 'Ny adiresy fandefasana',
    ajouter: 'Hanampy adiresy',
    nouvelle: 'Adiresy vaovao',
    modifierTitre: 'Hanova ny adiresy',
    modifier: 'Hanova',
    vide: 'Mbola tsy misy adiresy. Izay soratanao eto no ho vakian’ny fivarotana hanaterana anao.',
    compte: 'Adiresy {n} amin’ny {max}',
    compteUn: 'Adiresy 1 amin’ny {max}',
    plein: 'Adiresy {max} amin’ny {max} — fafao ny iray vao manampy.',
    nom: 'ANARAN’ITY ADIRESY ITY',
    maison: 'Trano',
    travail: 'Asa',
    autre: 'Hafa',
    nomLibre: 'Any amin’i neny, Fivarotana…',
    quartier: 'FOKONTANY',
    reperes: 'MARIKA',
    reperesExemple: 'Akaikin’ny epiceri Tsara, vavahady manga',
    reperesAide: 'Lazao ny fomba ahitana anao — izany no ho vakian’ny fivarotana.',
    numero: 'NOMERAON’NY MPANDRAY (tsy voatery)',
    numeroAide: 'Tsy voatery ny anao : an’ilay handray ny entana.',
    enregistrer: 'Tehirizina',
    supprimer: 'Fafao ity adiresy ity',
    confirmer: 'Hofafana ve ny « {nom} » ?',
    confirmerOui: 'Fafao',
    annuler: 'Aoka ihany',
    erreurs: {
      label: 'Litera 1 ka hatramin’ny 30',
      neighborhood: 'Litera 2 ka hatramin’ny 80',
      landmarks: 'Litera 300 farafahabetsany',
      recipientPhone: 'Nomerao finday malagasy (032 ka hatramin’ny 039)',
    },
    erreur: 'Nisy olana.',
    horsLigne: 'Tsy misy fifandraisana.',
    reessayer: 'Andramo indray',
  },
};
