/** F1.10 — la microcopie de la réservation. Source : `docs/design/F1.10-reservation.md` §4. */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesAchat {
  /** « Réservé {temps} » */
  readonly reserve: string;
  readonly suspendu: string;
  readonly expireTitre: string;
  /** « {article} est peut-être encore disponible. » */
  readonly expireCorps: string;
  readonly reprendre: string;
  /** « Vous êtes {n}ᵉ sur la liste — … » */
  readonly file: string;
  /** Revue — en tête de liste, « 1ᵉ » se lit mal : une phrase à part. */
  readonly fileTete: string;
  readonly quitterFile: string;
  /** « Plus que {minutes} min {secondes} s » */
  readonly lecteurReste: string;
}

export const LIBELLES_ACHAT: Readonly<Record<ScreenLanguage, LibellesAchat>> = {
  fr: {
    reserve: 'Réservé {temps}',
    suspendu: 'En attente de votre paiement',
    expireTitre: 'Votre réservation a expiré',
    expireCorps: '{article} est peut-être encore disponible.',
    reprendre: 'Reprendre',
    file: 'Vous êtes {n}ᵉ sur la liste — si la réservation expire, c’est pour vous.',
    fileTete: 'Vous êtes la prochaine sur la liste — si la réservation expire, c’est pour vous.',
    quitterFile: 'Quitter la liste',
    lecteurReste: 'Plus que {minutes} min {secondes} s',
  },
  mg: {
    reserve: 'Voatokana {temps}',
    suspendu: 'Miandry ny fandoavanao',
    expireTitre: 'Lany ny fotoana nitahirizana',
    expireCorps: 'Mety mbola misy {article}.',
    reprendre: 'Haka indray',
    file: 'Faha-{n} ianao — raha lany ny fotoana dia anao izy.',
    fileTete: 'Ianao no manaraka — raha lany ny fotoana dia anao izy.',
    quitterFile: 'Hiala amin’ny lisitra',
    lecteurReste: '{minutes} min {secondes} s sisa',
  },
};

/**
 * Design §1 — ce que le lecteur d'écran annonce : à chaque minute ronde et à
 * 30 s, pas à chaque seconde. `null` : rien à annoncer à cet instant.
 */
export function annonce(l: LibellesAchat, resteS: number): string | null {
  if (resteS <= 0 || !(resteS % 60 === 0 || resteS === 30)) return null;
  return l.lecteurReste
    .replace('{minutes}', String(Math.floor(resteS / 60)))
    .replace('{secondes}', String(resteS % 60));
}

/** La phrase de la carte de file selon la position (1 : « la prochaine »). */
export function texteFile(l: LibellesAchat, position: number): string {
  return position <= 1 ? l.fileTete : l.file.replace('{n}', String(position));
}
