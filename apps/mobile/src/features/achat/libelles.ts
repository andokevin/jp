/** F1.10 — la microcopie de la réservation. Source : `docs/design/F1.10-reservation.md` §4. */
import type { shipping } from '@jp/contracts';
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
  // ── F1.15 — la feuille « Je prends » (design §5) ─────────────────────────
  readonly jePrends: string;
  readonly unInstant: string;
  readonly variantes: string;
  readonly quantite: string;
  readonly moins: string;
  readonly plus: string;
  readonly sousTotal: string;
  readonly fraisPlusTard: string;
  /** « Il est à vous pendant {minutes} minutes. » */
  readonly aVous: string;
  readonly creerComptePayer: string;
  /** F3.1 — compte : la suite d'une réservation, le panier et ses frais. */
  readonly payer: string;
  readonly annulerReservation: string;
  readonly ruptureTitre: string;
  readonly ruptureCorps: string;
  /** « Il n'en reste que {n}. » — revue : la quantité voulue dépassait le stock. */
  readonly resteSeulement: string;
  readonly voirMaReservation: string;
  readonly encoreDisponible: string;
  readonly voirBoutique: string;
  readonly encaissementFerme: string;
  readonly encaissementFermeFiche: string;
  readonly enDirectSeulement: string;
  readonly plusPropose: string;
  readonly erreurReserver: string;
  readonly pasDeConnexion: string;
  readonly reessayer: string;
  readonly fermer: string;
  /** « Expédié en {n} jours » */
  readonly expedieEn: string;
  readonly expedieEn1: string;
  /** F5.9 (RD-2) — « {delai} en moyenne, sur ses {k} dernières expéditions » */
  readonly delaiMesure: string;
  /** F5.9 (RD-2) — « {delai} (annoncé par la boutique) » */
  readonly delaiDeclare: string;
  readonly delaiInconnu: string;
  /** « {variante}, épuisée » (lecteur d'écran). */
  readonly varianteEpuisee: string;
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
    jePrends: 'Je prends',
    unInstant: 'Un instant…',
    variantes: 'TAILLE / COULEUR',
    quantite: 'QUANTITÉ',
    moins: 'Une de moins',
    plus: 'Une de plus',
    sousTotal: 'Sous-total',
    fraisPlusTard: 'Les frais de livraison s’affichent à l’étape suivante, avant tout paiement.',
    aVous: 'Il est à vous pendant {minutes} minutes.',
    creerComptePayer: 'Créer mon compte pour payer',
    payer: 'Payer',
    annulerReservation: 'Annuler ma réservation',
    ruptureTitre: 'Désolé, le dernier vient de partir',
    ruptureCorps: 'Quelqu’un l’a réservé pendant que vous choisissiez.',
    resteSeulement: 'Il n’en reste que {n}.',
    voirMaReservation: 'Voir ma réservation',
    encoreDisponible: 'Encore disponible :',
    voirBoutique: 'Voir la boutique',
    encaissementFerme: 'Cette boutique ne peut pas encore encaisser.',
    encaissementFermeFiche:
      'Cette boutique ne peut pas encore encaisser : l’achat est fermé pour l’instant.',
    enDirectSeulement: 'Cet article s’achète pendant les directs de la boutique.',
    plusPropose: 'Cet article n’est plus proposé.',
    erreurReserver: 'Impossible de réserver pour l’instant.',
    pasDeConnexion: 'Pas de connexion',
    reessayer: 'Réessayer',
    fermer: 'Fermer',
    expedieEn: 'Expédié en {n} jours',
    expedieEn1: 'Expédié en 1 jour',
    delaiMesure: '{delai} en moyenne, sur ses {k} dernières expéditions',
    delaiDeclare: '{delai} (annoncé par la boutique)',
    delaiInconnu: 'Délai d’expédition pas encore connu',
    varianteEpuisee: '{variante}, épuisée',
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
    jePrends: 'Haka aho',
    unInstant: 'Kely monja…',
    variantes: 'HABE / LOKO',
    quantite: 'ISA',
    moins: 'Iray latsaka',
    plus: 'Iray fanampiny',
    sousTotal: 'Vidiny',
    fraisPlusTard: 'Aseho amin’ny dingana manaraka ny saran’ny fandefasana, alohan’ny fandoavana.',
    aVous: 'Anao mandritra ny {minutes} minitra.',
    creerComptePayer: 'Hanokatra kaonty handoavana',
    payer: 'Handoa',
    annulerReservation: 'Foano ny fitahirizana',
    ruptureTitre: 'Miala tsiny, lany ny farany',
    ruptureCorps: 'Nisy naka azy teo am-pisafidiananao.',
    resteSeulement: '{n} sisa no misy.',
    voirMaReservation: 'Jereo ny fitahirizako',
    encoreDisponible: 'Mbola misy :',
    voirBoutique: 'Jereo ny fivarotana',
    encaissementFerme: 'Tsy mbola mandray vola ity fivarotana ity.',
    encaissementFermeFiche:
      'Tsy mbola mandray vola ity fivarotana ity : mbola mihidy ny fividianana.',
    enDirectSeulement: 'Mandritra ny mivantana ihany no amidy ity.',
    plusPropose: 'Tsy amidy intsony ity.',
    erreurReserver: 'Tsy azo tehirizina aloha.',
    pasDeConnexion: 'Tsy misy tambajotra',
    reessayer: 'Andramo indray',
    fermer: 'Hidio',
    expedieEn: 'Alefa ao anatin’ny {n} andro',
    expedieEn1: 'Alefa ao anatin’ny 1 andro',
    delaiMesure: '{delai} eo ho eo, tamin’ireo fandefasana {k} farany',
    delaiDeclare: '{delai} (araka ny fivarotana)',
    delaiInconnu: 'Mbola tsy fantatra ny faharetan’ny fandefasana',
    varianteEpuisee: '{variante}, lany',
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

/**
 * RA-7, F5.9 (RD-2) — la ligne du délai d'expédition, en jours : mesuré (sur
 * combien d'expéditions), déclaré (dit comme tel), ou pas encore connu.
 */
export function texteDelai(l: LibellesAchat, d: shipping.ShippingDelay | null): string {
  if (d === null) return l.delaiInconnu;
  const delai = d.days === 1 ? l.expedieEn1 : l.expedieEn.replace('{n}', String(d.days));
  return d.source === 'measured'
    ? l.delaiMesure.replace('{delai}', delai).replace('{k}', String(d.sample))
    : l.delaiDeclare.replace('{delai}', delai);
}
