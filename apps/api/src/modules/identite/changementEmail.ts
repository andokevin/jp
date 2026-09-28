/**
 * Identite — le changement d'adresse email (F0.15)
 *
 * Spec : `docs/specs/F0.15-changement-email.md`. Une machine à quatre pas :
 * `requested` (code à l'ancienne) → `old_verified` (nouvelle adresse, code à
 * la nouvelle) → `completed` (bascule, avertissement à l'ancienne) →
 * éventuellement `contested` (l'ancienne adresse a dit « ce n'est pas moi »).
 */
import type { Language, PrismaClient } from '../../genere/prisma/client.js';
import type { emailChange } from '@jp/contracts';

/** RE-2 — les deux clés des codes d'une demande, jamais celles d'un autre parcours. */
export const cleCodeChangement = (demande: string, cote: 'ancienne' | 'nouvelle') =>
  `changement-email:${demande}:${cote}`;

export const changementEmail = {
  /** `GET /moi/email/changement`. */
  async lire(_db: PrismaClient, _userId: string): Promise<emailChange.EmailChangeState> {
    throw new Error('F0.15 — à écrire à l’étape backend (#561)');
  },
  /** `POST /moi/email/changement` — RE-4 : abandonne l'ouverte, code à l'ancienne. */
  async commencer(_db: PrismaClient, _userId: string): Promise<emailChange.EmailChangeSent> {
    throw new Error('F0.15 — à écrire à l’étape backend (#561)');
  },
  /** `POST …/ancienne` — RE-1. */
  async verifierAncienne(
    _db: PrismaClient,
    _userId: string,
    _code: string,
  ): Promise<emailChange.EmailChangeState> {
    throw new Error('F0.15 — à écrire à l’étape backend (#561)');
  },
  /** `POST …/nouvelle` — RE-3 : même réponse, adresse prise ou non. */
  async choisirNouvelle(
    _db: PrismaClient,
    _userId: string,
    _nouvelle: string,
  ): Promise<emailChange.EmailChangeSent> {
    throw new Error('F0.15 — à écrire à l’étape backend (#561)');
  },
  /** `POST …/confirmer` — la bascule, l'avertissement, l'audit (RE-5, RE-7). */
  async confirmer(
    _db: PrismaClient,
    _userId: string,
    _code: string,
    _langue: Language,
  ): Promise<emailChange.EmailChangeDone> {
    throw new Error('F0.15 — à écrire à l’étape backend (#561)');
  },
  /** `POST /identite/email/contester` — RE-5. */
  async contester(_db: PrismaClient, _jeton: string): Promise<emailChange.EmailChangeDone> {
    throw new Error('F0.15 — à écrire à l’étape backend (#561)');
  },
};
