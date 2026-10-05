// apps/api/src/modules/identite/erreurs.ts

/**
 * Identite — codes d'erreur stables
 */

import { ErreurMetier } from '../../plateforme/erreurs.js';

export const ERREURS = {
  // Le nom de la variable est celui du GABARIT (« {remaining} »), pas celui du
  // paramètre TypeScript. `traduire` substitue par nom : « essais » ne
  // remplaçait rien, et le jeton partait tel quel jusqu'à l'écran.
  OTP_INVALIDE: (essaisRestants: number) =>
    new ErreurMetier('OTP_INVALIDE', 400, 'error.otp_invalid', {
      variables: { remaining: essaisRestants },
    }),

  OTP_EXPIRE: () => new ErreurMetier('OTP_EXPIRE', 410, 'error.otp_expired'),

  OTP_TENTATIVES_DEPASSEES: () =>
    new ErreurMetier('OTP_TENTATIVES_DEPASSEES', 400, 'error.otp_attempts_exhausted'),

  OTP_DEBIT_DEPASSE: (duration: string) =>
    new ErreurMetier('OTP_DEBIT_DEPASSE', 429, 'error.otp_rate_limited', {
      variables: { duration },
    }),

  EMAIL_DEJA_UTILISE: () => new ErreurMetier('EMAIL_DEJA_UTILISE', 409, 'error.email_already_used'),

  IDENTIFIANTS_INCORRECTS: () =>
    new ErreurMetier('IDENTIFIANTS_INCORRECTS', 401, 'error.invalid_credentials'),

  // ── Changement d'adresse email (F0.15) ─────────────────────────────────────

  /** Aucune demande ouverte à ce pas (jamais commencée, expirée, remplacée). */
  CHANGEMENT_ABSENT: () => new ErreurMetier('CHANGEMENT_ABSENT', 409, 'error.email_change_absent'),

  /**
   * RE-3 — la nouvelle adresse est prise. Ne dit PAS pourquoi : levée
   * seulement après le code de la nouvelle adresse (spec F0.15).
   */
  EMAIL_INDISPONIBLE: () => new ErreurMetier('EMAIL_INDISPONIBLE', 409, 'error.email_unavailable'),

  /** RE-5 — lien inconnu, déjà utilisé, ou plus de sept jours. Une seule réponse. */
  CONTESTATION_INVALIDE: () =>
    new ErreurMetier('CONTESTATION_INVALIDE', 400, 'error.contest_invalid'),

  // ── Téléphone en contact de livraison (F0.16) ─────────────────────────────

  /** Un code à vérifier alors qu'aucun numéro n'est enregistré. */
  TELEPHONE_ABSENT: () => new ErreurMetier('TELEPHONE_ABSENT', 409, 'error.phone_absent'),

  /** Le fournisseur SMS a refusé ou ne répond pas. Le client propose de continuer (R-C16). */
  SMS_INDISPONIBLE: () => new ErreurMetier('SMS_INDISPONIBLE', 503, 'error.sms_unavailable'),

  TOKEN_EXTERNE_INVALIDE: () =>
    new ErreurMetier('TOKEN_EXTERNE_INVALIDE', 401, 'error.invalid_external_token'),

  EMAIL_NON_VERIFIE: () => new ErreurMetier('EMAIL_NON_VERIFIE', 403, 'error.email_unverified'),

  // ── Session longue et multi-appareil (F0.2) ───────────────────────────────

  REJEU_DETECTE: () => new ErreurMetier('REJEU_DETECTE', 401, 'error.token_replayed'),

  REVERIFICATION_REQUISE: () =>
    new ErreurMetier('REVERIFICATION_REQUISE', 403, 'error.reverification_required'),

  // ── Vérification boutique (F0.6) — spec technique §8 ──────────────────────

  DOSSIER_DEJA_VALIDE: () =>
    new ErreurMetier('DOSSIER_DEJA_VALIDE', 409, 'verification.deja_validee'),

  REFUS_DEFINITIF: () => new ErreurMetier('REFUS_DEFINITIF', 403, 'verification.refus_definitif'),

  MSISDN_INVALIDE: () =>
    new ErreurMetier('MSISDN_INVALIDE', 400, 'verification.msisdn_invalide', {
      champs: { msisdn: 'format' },
    }),

  /** 503 : le dépôt n'a rien consommé, il se refait tel quel (fonctionnel §5.11). */
  PRESTATAIRE_INDISPONIBLE: () =>
    new ErreurMetier('PRESTATAIRE_INDISPONIBLE', 503, 'verification.prestataire_indisponible'),

  // ── Compte (F0.11) ────────────────────────────────────────────────────────

  CONFIRMATION_INVALIDE: () =>
    new ErreurMetier('CONFIRMATION_INVALIDE', 400, 'compte.confirmation_invalide', {
      champs: { confirmation: 'mot' },
    }),

  /** 409 : la route y ajoute `blocages[]`, pour que l'écran n'ait pas à relire l'état. */
  SUPPRESSION_BLOQUEE: () =>
    new ErreurMetier('SUPPRESSION_BLOQUEE', 409, 'compte.suppression_bloquee'),

  SUPPRESSION_ABSENTE: () =>
    new ErreurMetier('SUPPRESSION_ABSENTE', 404, 'compte.suppression_absente'),

  COMPTE_SUSPENDU: () => new ErreurMetier('COMPTE_SUSPENDU', 403, 'compte.suspendu'),

  MOTIF_OBLIGATOIRE: () =>
    new ErreurMetier('MOTIF_OBLIGATOIRE', 400, 'verification.motif_obligatoire'),
} as const;

export type CodeErreur = keyof typeof ERREURS;
