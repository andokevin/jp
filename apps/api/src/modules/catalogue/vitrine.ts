/**
 * Catalogue — la vitrine publique (F1.11, RV-1 à RV-8)
 *
 * Spec : docs/specs/F1.11-vitrine.md. **Lecture seule, sans compte.** Chaque
 * projection écrit ses champs un à un : rien de privé ne sort par un
 * `select` trop large (le réservé, le statut de vérification, le msisdn).
 */
import type { Page, storefront as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import type { Stockage } from '../../plateforme/stockage.js';

const AFAIRE = () => new Error('F1.11 — à écrire (#67)');

/** RV-2, RV-3 — la boutique vivante désignée par son identifiant ou son slug ; 404 sinon. */
export async function resoudre(db: PrismaClient, ref: string): Promise<{ readonly id: string }> {
  void [db, ref];
  throw AFAIRE();
}

/** D1 — l'en-tête et la première page d'articles. */
export async function lire(
  db: PrismaClient,
  stockage: Stockage,
  ref: string,
  taille: number,
): Promise<contrat.Storefront> {
  void [db, stockage, ref, taille];
  throw AFAIRE();
}

/** RV-4, D2 — la grille : en ligne seulement, par date de publication. */
export async function articles(
  db: PrismaClient,
  stockage: Stockage,
  ref: string,
  curseur: string | undefined,
  taille: number,
): Promise<Page<contrat.StorefrontTile>> {
  void [db, stockage, ref, curseur, taille];
  throw AFAIRE();
}

/** RV-7, D5 — les avis, les plus récents d'abord. */
export async function avis(
  db: PrismaClient,
  ref: string,
  curseur: string | undefined,
  taille: number,
): Promise<Page<contrat.StorefrontReview>> {
  void [db, ref, curseur, taille];
  throw AFAIRE();
}

/** Les directs à venir ou en cours, puis les passés avec replay. */
export async function directs(
  db: PrismaClient,
  ref: string,
  curseur: string | undefined,
  taille: number,
): Promise<contrat.StorefrontLives> {
  void [db, ref, curseur, taille];
  throw AFAIRE();
}

/** RV-5, RV-6 — la fiche publique : en ligne ou masquée, d'une boutique vivante. */
export async function fiche(
  db: PrismaClient,
  stockage: Stockage,
  articleId: string,
): Promise<contrat.ArticlePublic> {
  void [db, stockage, articleId];
  throw AFAIRE();
}

/** D3 — « À propos », par la propriétaire. */
export async function fixerDescription(
  db: PrismaClient,
  userId: string,
  saisie: contrat.ShopDescription,
): Promise<void> {
  void [db, userId, saisie];
  throw AFAIRE();
}
