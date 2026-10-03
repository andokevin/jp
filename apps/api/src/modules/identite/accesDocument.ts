/**
 * `accesDocument` — la porte unique vers une pièce d'identité (F0.6, §9)
 *
 * JP ne détient aucune pièce *(D1, D3)* : `R-V5` est tenue **par l'absence**.
 * Reste le besoin légitime — un litige, une réquisition. Cette fonction est la
 * SEULE du dépôt capable d'obtenir un lien vers une image de pièce, et elle
 * fait trois choses dans cet ordre, sans exception :
 *
 *   1. exiger un motif écrit ;
 *   2. écrire le journal ;
 *   3. demander le lien au prestataire.
 *
 * **Le journal AVANT le lien.** Après, un appel qui échoue — ou un processus
 * tué — rendrait le lien sans trace. Avant, le pire cas est une ligne de
 * journal pour un accès qui n'a pas abouti : un journal qui surestime plutôt
 * qu'un journal qui ment.
 *
 * **Pas de route dans ce sprint.** §8.5 prévoit `GET /admin/verifications/…` ;
 * elle suppose un rôle d'opérateur authentifié, qui n'existe pas encore
 * (`apps/admin` n'a pas de coquille, DP-05). Une route dont la garde de rôle
 * serait inventée pour l'occasion serait la faille de ce module.
 */
import type { PrismaClient } from '../../genere/prisma/client.js';
import { journaliser } from '../../plateforme/audit.js';
import { erreurs as erreursPlateforme } from '../../plateforme/erreurs.js';
import { ERREURS } from './erreurs.js';
import { ACTIONS_VERIFICATION } from './verification.js';
import type { Prestataire, TypePiece } from './prestataire/didit.js';

export interface DemandeAcces {
  readonly dossierId: string;
  readonly type: TypePiece;
  /** Libre, obligatoire. Une liste fermée se remplit toujours par son premier élément. */
  readonly motif: string;
  readonly acteurId: string;
}

/**
 * Rend un lien présigné, de courte durée, **à ne pas conserver** : ni base, ni
 * cache, ni second envoi. Une seconde consultation est une seconde ligne de
 * journal — c'est le but.
 */
export async function accesDocument(
  db: PrismaClient,
  prestataire: Prestataire,
  p: DemandeAcces,
): Promise<string | null> {
  // 1. Un motif écrit.
  const motif = p.motif.trim();
  if (motif === '') throw ERREURS.MOTIF_OBLIGATOIRE();

  // La tentative DÉCIDÉE la plus récente : c'est elle que l'on conteste dans
  // un litige. À défaut (dossier en cours), la dernière ouverte.
  const tentative =
    (await db.verificationSession.findFirst({
      where: { dossierId: p.dossierId, decideLe: { not: null } },
      orderBy: { decideLe: 'desc' },
      select: { sessionPrestataire: true },
    })) ??
    (await db.verificationSession.findFirst({
      where: { dossierId: p.dossierId },
      orderBy: { creeLe: 'desc' },
      select: { sessionPrestataire: true },
    }));
  if (!tentative) throw erreursPlateforme.introuvable();

  // 2. Le journal D'ABORD. `journaliser` ne lève jamais : c'est une trace, pas
  // une barrière — la barrière est la garde de rôle de l'appelant.
  await journaliser(db, {
    action: ACTIONS_VERIFICATION.pieceAcces,
    cibleType: 'verification_request',
    targetId: p.dossierId,
    apres: { type: p.type, motif },
    actorId: p.acteurId,
  });

  // 3. Le lien ENSUITE.
  return prestataire.lienPiece(tentative.sessionPrestataire, p.type);
}
