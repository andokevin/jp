/** V2-9 — les mots du parrainage. ⚠ Le malgache attend une relecture. */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesParrainage {
  readonly titre: string;
  readonly chargement: string;
  readonly erreur: string;
  readonly horsLigne: string;
  readonly reessayer: string;
  // ── Inviter une amie ─────────────────────────────────────────────────
  readonly inviterAmie: string;
  /** « Elle a 10 % (jusqu'à 10 000 Ar) sur sa première commande… » */
  readonly reglesAmie: (pourCent: number, max: string, bon: string, jours: number) => string;
  readonly monCode: string;
  readonly partager: string;
  /** Le message envoyé à l'amie. */
  readonly messageAmie: (code: string, pourCent: number) => string;
  /** « 2 amies invitées · 1 commande confirmée » */
  readonly compteAmies: (attente: number, validees: number) => string;
  // ── Inviter une boutique ─────────────────────────────────────────────
  readonly inviterBoutique: string;
  readonly reglesBoutique: (jours: number) => string;
  readonly messageBoutique: (code: string) => string;
  readonly compteBoutiques: (attente: number, validees: number) => string;
  readonly commissionReduite: (jusquau: string) => string;
  // ── Mes bons ─────────────────────────────────────────────────────────
  readonly mesBons: string;
  readonly bon: (montant: string) => string;
  readonly expireLe: (date: string) => string;
  readonly statuts: Readonly<Record<'disponible' | 'reserve' | 'utilise' | 'expire', string>>;
  readonly bonAide: (minimum: string) => string;
  // ── J'ai un code ─────────────────────────────────────────────────────
  readonly jaiUnCode: string;
  readonly champCode: string;
  readonly exempleCode: string;
  readonly formatCode: string;
  readonly valider: string;
  readonly envoi: string;
  readonly invitee: Readonly<Record<'acheteuse' | 'boutique', string>>;
  readonly remiseAttend: (pourCent: number) => string;
  readonly mois: readonly string[];
}

export const LIBELLES_PARRAINAGE: Readonly<Record<ScreenLanguage, LibellesParrainage>> = {
  fr: {
    titre: 'Parrainage',
    chargement: 'Chargement…',
    erreur: 'Le parrainage n’a pas pu être chargé.',
    horsLigne: 'Pas de connexion.',
    reessayer: 'Réessayer',
    inviterAmie: 'Inviter une amie',
    reglesAmie: (p, max, bon, j) =>
      `Elle a ${p} % (jusqu’à ${max} Ar) sur sa première commande. Quand elle la confirme, vous recevez un bon de ${bon} Ar, valable ${j} jours.`,
    monCode: 'Mon code',
    partager: 'Partager mon code',
    messageAmie: (code, p) =>
      `Je t’invite sur JP ! Avec mon code ${code}, tu as ${p} % sur ta première commande.`,
    compteAmies: (a, v) => `${a + v} invitée(s) · ${v} commande(s) confirmée(s)`,
    inviterBoutique: 'Inviter une boutique',
    reglesBoutique: (j) =>
      `À sa première vente, votre commission JP est divisée par deux pendant ${j} jours.`,
    messageBoutique: (code) =>
      `Vends sur JP ! À l’ouverture de ta boutique, saisis mon code ${code} dans Moi › Parrainage.`,
    compteBoutiques: (a, v) => `${a + v} invitée(s) · ${v} ayant vendu`,
    commissionReduite: (d) => `Commission réduite jusqu’au ${d}.`,
    mesBons: 'Mes bons',
    bon: (m) => `Bon de ${m} Ar`,
    expireLe: (d) => `Jusqu’au ${d}`,
    statuts: {
      disponible: 'Disponible',
      reserve: 'Sur une commande à payer',
      utilise: 'Utilisé',
      expire: 'Expiré',
    },
    bonAide: (m) => `Il s’applique tout seul à votre prochaine commande d’au moins ${m} Ar.`,
    jaiUnCode: 'J’ai un code',
    champCode: 'Code de parrainage',
    exempleCode: 'JP AB2 3CD',
    formatCode: 'Un code commence par JP, suivi de 6 lettres ou chiffres.',
    valider: 'Valider le code',
    envoi: 'Envoi…',
    invitee: {
      acheteuse: 'Vous avez été invitée par une amie.',
      boutique: 'Votre boutique a été invitée par une autre boutique.',
    },
    remiseAttend: (p) => `Votre réduction de ${p} % s’applique à votre première commande.`,
    mois: [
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
  },
  mg: {
    titre: 'Fanolorana',
    chargement: 'Mampiditra…',
    erreur: 'Tsy voaangona ny fanolorana.',
    horsLigne: 'Tsy misy tambajotra.',
    reessayer: 'Andramo indray',
    inviterAmie: 'Hanasa namana',
    reglesAmie: (p, max, bon, j) =>
      `Mahazo ${p} % (hatramin’ny ${max} Ar) izy amin’ny kaomandiny voalohany. Rehefa voamarina, mahazo tapakila ${bon} Ar ianao, ${j} andro.`,
    monCode: 'Ny kaodiko',
    partager: 'Hizara ny kaodiko',
    messageAmie: (code, p) =>
      `Manasa anao amin’ny JP aho! Amin’ny kaodiko ${code}, mahazo ${p} % ianao amin’ny kaomandy voalohany.`,
    compteAmies: (a, v) => `${a + v} nasaina · ${v} voamarina`,
    inviterBoutique: 'Hanasa fivarotana',
    reglesBoutique: (j) => `Amin’ny varotra voalohany, mihena antsasany ny komisiona ${j} andro.`,
    messageBoutique: (code) =>
      `Mivarotra amin’ny JP! Ampidiro ny kaodiko ${code} ao amin’ny Izaho › Fanolorana.`,
    compteBoutiques: (a, v) => `${a + v} nasaina · ${v} nivarotra`,
    commissionReduite: (d) => `Komisiona nahena hatramin’ny ${d}.`,
    mesBons: 'Ny tapakilako',
    bon: (m) => `Tapakila ${m} Ar`,
    expireLe: (d) => `Hatramin’ny ${d}`,
    statuts: {
      disponible: 'Azo ampiasaina',
      reserve: 'Amin’ny kaomandy tsy voaloa',
      utilise: 'Efa nampiasaina',
      expire: 'Lany daty',
    },
    bonAide: (m) => `Mihatra ho azy amin’ny kaomandy manaraka farafahakeliny ${m} Ar.`,
    jaiUnCode: 'Manana kaody aho',
    champCode: 'Kaody fanolorana',
    exempleCode: 'JP AB2 3CD',
    formatCode: 'Manomboka amin’ny JP ny kaody, arahin’ny litera na isa 6.',
    valider: 'Hamarino',
    envoi: 'Alefa…',
    invitee: {
      acheteuse: 'Nasain’ny namana ianao.',
      boutique: 'Nasain’ny fivarotana hafa ny fivarotanao.',
    },
    remiseAttend: (p) => `Mihatra amin’ny kaomandy voalohany ny fihenam-bidy ${p} %.`,
    mois: ['Jan', 'Feb', 'Mar', 'Apr', 'Mey', 'Jon', 'Jol', 'Aog', 'Sep', 'Okt', 'Nov', 'Des'],
  },
};
