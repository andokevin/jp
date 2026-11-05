/**
 * Module identite — Comptes, sessions, vérification d'identité, rôles
 *
 * Règles : R-C, R-V · Dépend de : aucun
 *
 * L'adresse électronique est l'identifiant du compte ; le téléphone n'est
 * qu'un contact de livraison. La réponse d'envoi de code est identique
 * que le compte existe ou non — sinon l'écran d'entrée devient un
 * annuaire des personnes inscrites *(R-C9)*.
 *
 * **La façade du module.** Les autres modules importent d'ici, jamais un
 * fichier interne. Le dépôt et les routes ne sortent pas.
 */

export { service } from './service.js';
export { routes } from './routes.js';
export { ERREURS } from './erreurs.js';
export type { CodeErreur } from './erreurs.js';
export { EMIS, CONSOMMES } from './events.js';

// ── F0.6 — vérification boutique ────────────────────────────────────────────
// `jobs/verification.ts` entre par ici, jamais par `verification.ts`.
export { verification as verificationBoutique } from './verification.js';
export type { DependancesVerification, IssueDecision } from './verification.js';
export type { OptionsVerification } from './routes.js';
export type { Prestataire } from './prestataire/didit.js';
export { accesDocument } from './accesDocument.js';

import type { ConfigVerification } from '../../plateforme/config.js';
import type { DependancesVerification } from './verification.js';
import { creerClientDidit } from './prestataire/didit.js';

/**
 * Les dépendances du flux, construites depuis la configuration — UNE fois,
 * pour `main.ts` comme pour `travailleurs.ts`. Deux constructions à la main
 * finiraient par diverger (un délai ici, pas là).
 */
export function dependancesVerification(cfg: ConfigVerification): DependancesVerification {
  return { prestataire: creerClientDidit(cfg), poivre: cfg.poivreEmpreinte };
}

// ── F0.7 — le résumé de boutique, la seule porte de sortie d'une boutique ──
export {
  SELECT_RESUME_BOUTIQUE,
  resumeBoutique,
  encaissementOuvert,
  encaissementOuvertSql,
  SELECT_ENCAISSEMENT,
  verifierPourDemo,
} from './resume-boutique.js';
export type { LigneResumeBoutique } from './resume-boutique.js';

// ── F0.11 — le compte ───────────────────────────────────────────────────────
export { compte, STATUTS_VISIBLES } from './compte.js';

// ── F0.5 — le profil acheteur, la porte des futurs lecteurs (fil, filtre, « Je prends »)
export { profilAcheteur } from './profil.js';

// ── F0.8 — la langue du compte, pour le futur module notification ──────────
export { langueCompte } from './langue.js';

// ── F0.9 — le mode économie de données du compte ────────────────────────────
export { economieCompte } from './economie.js';

// ── F0.12 — le blocage : `relation` et `exclus` pour les modules SOCIAUX ────
// (commentaires, questions, chat de direct, abonnés, fil). ⛔ Jamais les
// modules commerciaux — RB-2 : un blocage n'arrête pas une commande.
export { blocages } from './blocages.js';

// ── F0.16 — téléphone ───────────────────────────────────────────────────────
// La future expédition (F3.3) fige `verified_phone` par ici.
export { telephoneVerifie } from './telephone.js';
