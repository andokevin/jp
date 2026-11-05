/** V2-8 — les mots du partage. ⚠ Le malgache attend une relecture. */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesPartage {
  readonly partager: string;
  readonly titre: string;
  readonly apercu: string;
  readonly whatsapp: string;
  readonly messenger: string;
  readonly facebook: string;
  readonly autre: string;
  readonly preparation: string;
  readonly repli: string;
  readonly fermer: string;
}

export const LIBELLES_PARTAGE: Readonly<Record<ScreenLanguage, LibellesPartage>> = {
  fr: {
    partager: '↗ Partager',
    titre: 'Partager',
    apercu: 'Ce que la personne verra :',
    whatsapp: 'WhatsApp',
    messenger: 'Messenger',
    facebook: 'Facebook',
    autre: 'Autres…',
    preparation: 'Préparation du lien…',
    repli: 'Hors ligne : le lien direct sera partagé.',
    fermer: 'Fermer',
  },
  mg: {
    partager: '↗ Zarao',
    titre: 'Zarao',
    apercu: 'Izao no ho hitan’ilay olona :',
    whatsapp: 'WhatsApp',
    messenger: 'Messenger',
    facebook: 'Facebook',
    autre: 'Hafa…',
    preparation: 'Manomana ny rohy…',
    repli: 'Tsy misy tambajotra : ny rohy mivantana no hozaraina.',
    fermer: 'Hidio',
  },
};
