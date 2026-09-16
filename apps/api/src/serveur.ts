/**
 * Le serveur — Fastify, service unique modulaire
 *
 * Un seul service, dix-sept modules. Pas de micro-services : à cette taille
 * d’équipe, le coût de coordination dépasse le gain d’isolation.
 *
 * Rempli par `S3`. Voir `plan/VAGUE0-socle.md`.
 */

import { FILES } from './jobs/index.js';
import { CANAUX } from './temps-reel/index.js';

/**
 * Les dix-sept domaines, dans l'ordre de PLAN_SOCLE §3.
 *
 * `univers` vient EN PREMIER, et ce n'est pas alphabétique : il ne dépend de
 * rien et tout le monde le lit. Il porte les règles qui varient d'un univers à
 * l'autre — commission, livraison, champs de fiche, motifs de litige recevables.
 * `catalogue`, `commande` et `litige` l'interrogent ; il n'interroge personne.
 *
 * Il manquait à cette liste alors que son dossier existe et que
 * `docs/ARCHITECTURE.md` en annonçait dix-sept : l'inventaire mentait.
 */
export const MODULES = [
  'univers',
  'identite',
  'catalogue',
  'stock',
  'commande',
  'paiement',
  'sequestre',
  'livraison',
  'contenu',
  'createur',
  'fidelite',
  'promotion',
  'evenement',
  'litige',
  'moderation',
  'notification',
  'exploitation',
] as const;

export type Module = (typeof MODULES)[number];

export const inventaire = {
  modules: MODULES,
  files: Object.keys(FILES),
  canaux: Object.keys(CANAUX),
} as const;
