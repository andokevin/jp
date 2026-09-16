/**
 * Contrat — vérification de boutique (KYC), F0.6
 *
 * **Le dossier est ce que la boutique voit ; la tentative est ce que le
 * prestataire voit** *(spec F0.6 §3)*. Ce contrat ne sort que le premier, plus
 * le strict nécessaire du second : « peut-on reprendre ? » et « depuis quand
 * attend-on ? ». Le reste — statut brut du prestataire, codes d'avertissement,
 * verdicts par point de contrôle — ne franchit pas l'API publique.
 *
 * **Rien de ce que porte la pièce d'identité n'apparaît ici** *(`DP-17`,
 * spec §D3)* : ni nom lu sur le document, ni date de naissance, ni numéro. Un
 * champ ajouté à ce fichier serait un champ qu'un client pourrait afficher,
 * donc un champ qu'il faudrait stocker.
 *
 * ⚠ Identifiants de schéma en anglais, **clés JSON en français** — la
 * convention du dépôt.
 */
import { z } from 'zod';

// ═══════════════════════════════════════════════════════════════════════════
// Les états que la boutique voit
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Quatre valeurs, et pas une de plus.
 *
 * `In Review` et `Abandoned` du prestataire se projettent tous deux sur
 * `en_cours` *(décisions D8 et D9)* : ce sont des états internes à Didit, la
 * boutique n'a rien à faire de plus dans un cas comme dans l'autre. La nuance
 * est portée par `reprisePossible` et par le temps écoulé, pas par un statut
 * de plus que chaque `switch` devrait traiter.
 */
export const DOSSIER_STATUSES = ['absente', 'en_cours', 'verifiee', 'refusee'] as const;
export type DossierStatus = (typeof DOSSIER_STATUSES)[number];

// ═══════════════════════════════════════════════════════════════════════════
// Les motifs de refus
// ═══════════════════════════════════════════════════════════════════════════

/**
 * **Un code, jamais une phrase.** Le serveur envoie le code, le client rend le
 * texte dans la langue de l'écran. Une phrase transmise par l'API arriverait
 * dans la langue que le serveur a devinée, sur un écran qui en affiche une
 * autre — et `R-V3` exige un motif *lisible*, donc dans la bonne langue.
 *
 * L'ordre est celui de la spécification fonctionnelle §6.1.
 */
export const REFUSAL_REASONS = [
  'PIECE_ILLISIBLE',
  'PIECE_EXPIREE',
  'PIECE_NON_AUTHENTIQUE',
  'VISAGE_NON_CONFORME',
  'VISAGE_DIFFERENT',
  'NOM_MOBILE_MONEY_DIFFERENT',
  'PIECE_DEJA_UTILISEE',
  'MINEUR',
  'CONTROLE_COMPLEMENTAIRE',
] as const;
export type RefusalReason = (typeof REFUSAL_REASONS)[number];

/**
 * Les deux refus qui ne se retentent pas.
 *
 * `MINEUR` est définitif par règle *(R-V6)*. `CONTROLE_COMPLEMENTAIRE` ne l'est
 * pas *par nature* — il ne se corrige simplement pas en redéposant : la suite
 * passe par la récupération assistée *(`DP-18`)*. Les distinguer ici plutôt que
 * dans chaque écran évite qu'un client propose « Recommencer » sur l'un des
 * deux.
 */
export const FINAL_REFUSALS: readonly RefusalReason[] = ['MINEUR', 'CONTROLE_COMPLEMENTAIRE'];

export function isFinalRefusal(motif: RefusalReason | null): boolean {
  return motif !== null && FINAL_REFUSALS.includes(motif);
}

// ═══════════════════════════════════════════════════════════════════════════
// Les deux champs saisis
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Le numéro Mobile Money.
 *
 * **Volontairement PAS restreint aux préfixes des trois opérateurs.** Un
 * `^0(32|33|34)` paraît plus sûr et ne l'est pas : le jour où un opérateur
 * ouvre une plage, l'application refuse des numéros parfaitement valides et il
 * faut publier une version pour les accepter. Le format tient donc à ce qui ne
 * bouge pas — dix chiffres, un zéro devant — et c'est l'opérateur qui tranche
 * en dernier ressort, au premier versement.
 */
export const msisdn = z
  .string()
  .regex(/^0[0-9]{9}$/, { message: 'Le numéro doit contenir 10 chiffres et commencer par 0.' });

/**
 * Le nom du titulaire, **déclaré**.
 *
 * Il part au prestataire en `expected_details` et c'est lui qui le confronte à
 * la pièce *(décision D6)*. Aucune normalisation ici : retirer les accents ou
 * réordonner nom et prénom avant l'envoi fausserait la comparaison que nous ne
 * faisons pas nous-mêmes.
 */
export const accountHolder = z
  .string()
  .trim()
  .min(2, { message: 'Indiquez le nom du titulaire du compte.' })
  .max(120);

// ═══════════════════════════════════════════════════════════════════════════
// Les trois routes
// ═══════════════════════════════════════════════════════════════════════════

/** `POST /boutique/verification` — déposer. */
export const DepositRequestSchema = z.object({
  msisdn,
  nomTitulaire: accountHolder,
});
export type DepositRequest = z.infer<typeof DepositRequestSchema>;

/**
 * La réponse au dépôt — et à la reprise, qui rend la même chose.
 *
 * `url` est **un droit au porteur** : quiconque l'ouvre peut dérouler la
 * vérification à la place de la personne. Elle n'est rendue qu'au déposant,
 * n'est jamais journalisée, et n'est jamais conservée — ni en base côté
 * serveur *(spec §3.2)*, ni dans un cache côté client.
 */
export const DepositResponseSchema = z.object({
  dossierId: z.string().min(1),
  tentativeId: z.string().min(1),
  url: z.string().url(),
  /** Échéance de la session du prestataire, en ISO 8601. `null` s'il n'en donne pas. */
  expireLe: z.string().datetime().nullable(),
  statut: z.enum(DOSSIER_STATUSES),
});
export type DepositResponse = z.infer<typeof DepositResponseSchema>;

/**
 * `GET /boutique/verification` — suivre.
 *
 * **`deposeLe` est ce qui permet à l'écran de changer de phrase au-delà de
 * cinq minutes** sans qu'un statut de plus existe *(décision D8)*. Il vient du
 * serveur et jamais d'une horloge locale : le téléphone peut être déréglé, et
 * un « il y a 4 heures » faux sur un dossier d'une minute ferait paniquer.
 */
export const StatusResponseSchema = z.object({
  statut: z.enum(DOSSIER_STATUSES),
  /**
   * L'identifiant du dossier. Sert de **numéro à donner au support** dans le
   * seul motif qui en renvoie un *(`CONTROLE_COMPLEMENTAIRE`, `DP-18`)*.
   */
  dossierId: z.string().min(1).nullable(),
  /**
   * Le nom du titulaire **tel qu'il a été déclaré** — jamais celui lu sur la
   * pièce *(`D3`)*.
   *
   * Il est ici parce que `R-V3` l'exige : « le nom que vous avez indiqué
   * (Rasoa Voahangy) ne correspond pas » est actionnable, « le nom ne
   * correspond pas » ne l'est pas. C'est une valeur que la personne a tapée
   * elle-même et que le serveur détient déjà ; la renvoyer n'ajoute aucune
   * donnée au système.
   */
  nomTitulaire: z.string().nullable(),
  /** Vrai pour un parcours interrompu, abandonné ou expiré chez le prestataire. */
  reprisePossible: z.boolean(),
  /** Présente **uniquement** si une reprise est possible — voir `DepositResponseSchema`. */
  url: z.string().url().nullable(),
  motif: z.enum(REFUSAL_REASONS).nullable(),
  /** Aucune reprise n'est offerte, quel que soit le motif *(R-V6, `DP-18`)*. */
  refusDefinitif: z.boolean(),
  deposeLe: z.string().datetime().nullable(),
  decideLe: z.string().datetime().nullable(),
});
export type StatusResponse = z.infer<typeof StatusResponseSchema>;

/** Les chemins, écrits une fois. Un littéral recopié se désynchronise. */
export const PATHS = {
  deposer: '/boutique/verification',
  statut: '/boutique/verification',
  tentative: '/boutique/verification/tentative',
} as const;
