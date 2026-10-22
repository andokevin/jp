/**
 * La boutique d'un compte — F1.1 (RA-1, D1)
 *
 * Une boutique par compte, ouverte une fois : l'unicité `shop.user_id` en base
 * tranche, une seconde demande rend la même boutique. Toutes les routes
 * `/boutique/*` passent par `exiger`, qui transforme « ce compte » en « cette
 * boutique » — le `shop_id` ne vient JAMAIS de l'adresse ni du corps.
 */
import { randomBytes } from 'node:crypto';
import { article as contrat, shipping } from '@jp/contracts';
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';
import { ERREURS } from './erreurs.js';
import { estUuid } from '../../plateforme/uuid.js';

/** D1 — écrite dans le contrat : l'écran d'ouverture montre le même lien. */
export const slugDe = contrat.slugDe;

/** 4 caractères ajoutés au lien en cas de collision : `chez-hanta-k3x9`. */
function suffixe(): string {
  return randomBytes(3)
    .toString('base64url')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, 'x')
    .slice(0, 4);
}

/**
 * La contrainte unique qu'une création a heurtée, ou `null` si ce n'en est pas
 * une. Prisma 7, derrière l'adaptateur `pg`, ne nomme plus toujours la colonne
 * (`meta.target` absent) : on la lit si elle est là, sinon on demande à la
 * base laquelle des deux est prise — le compte a-t-il déjà une boutique ?
 */
async function champEnConflit(
  db: PrismaClient,
  e: unknown,
  userId: string,
): Promise<string | null> {
  const erreur = e as { code?: string; meta?: { target?: unknown } };
  if (erreur.code !== 'P2002') return null;
  const cible = erreur.meta?.target;
  const texte = Array.isArray(cible) ? cible.join(',') : String(cible ?? '');
  if (texte.includes('slug')) return 'slug';
  if (texte.includes('user')) return 'user';
  const deja = await db.shop.findUnique({ where: { userId }, select: { id: true } });
  return deja ? 'user' : 'slug';
}

/** F1.11 (D3) — la description rejoint la vue de la propriétaire ; F5.9, ses délais. */
const VUE = {
  id: true,
  name: true,
  slug: true,
  description: true,
  averageShippingDelay: true,
  shippingDelaySample: true,
  declaredShippingDays: true,
} as const;

type LigneVue = Prisma.ShopGetPayload<{ select: typeof VUE }>;

function vue(b: LigneVue): contrat.ShopOwn {
  const d = shipping.delaiAnnonce(b);
  return {
    id: b.id,
    name: b.name,
    slug: b.slug,
    description: b.description,
    declaredShippingDays: b.declaredShippingDays,
    measuredShippingDays: d?.source === 'measured' ? d.days : null,
  };
}

export const boutique = {
  /**
   * RA-1 — ouvre la boutique de `userId`, ou rend celle qui existe déjà
   * (`creee: false`). Un compte qui a déjà acheté est un compte acheteur
   * (DP-02) : il n'ouvre pas de boutique.
   */
  async ouvrir(
    db: PrismaClient,
    userId: string,
    nom: string,
  ): Promise<{ readonly boutique: contrat.ShopOwn; readonly creee: boolean }> {
    const existante = await db.shop.findUnique({ where: { userId }, select: VUE });
    if (existante) return { boutique: vue(existante), creee: false };
    const achat = await db.salesOrder.findFirst({
      where: { buyerId: userId },
      select: { id: true },
    });
    if (achat) {
      throw ERREURS.COMPTE_ACHETEUR();
    }
    // F1.11 (RV-3) — un slug en forme d'uuid serait lu comme un identifiant
    // (la base le refuse, `shop_slug_pas_uuid`) : préfixé.
    const brut = slugDe(nom) || 'boutique';
    const racine = estUuid(brut) ? `b-${brut}` : brut;
    for (let essai = 0; essai < 4; essai += 1) {
      const slug = essai === 0 ? racine : `${racine}-${suffixe()}`;
      try {
        const creee = await db.shop.create({ data: { userId, name: nom, slug }, select: VUE });
        return { boutique: vue(creee), creee: true };
      } catch (e) {
        const champ = await champEnConflit(db, e, userId);
        // Deux demandes simultanées du même compte : la seconde perd la course
        // et rend la boutique de la première.
        if (champ === 'user') {
          const gagnante = await db.shop.findUnique({ where: { userId }, select: VUE });
          if (gagnante) return { boutique: vue(gagnante), creee: false };
        }
        if (champ !== 'slug') throw e;
      }
    }
    throw new Error('aucun lien libre après quatre essais');
  },

  /** La boutique de `userId`, ou `null`. */
  async lire(db: PrismaClient, userId: string): Promise<contrat.ShopOwn | null> {
    const b = await db.shop.findFirst({ where: { userId, deletedAt: null }, select: VUE });
    return b ? vue(b) : null;
  },

  /** F5.9 (RD-2) — le délai que la boutique annonce ; `null` le retire. Rend sa boutique. */
  async fixerDelaiDeclare(
    db: PrismaClient,
    userId: string,
    saisie: shipping.DeclaredShippingDelay,
  ): Promise<contrat.ShopOwn> {
    const { count } = await db.shop.updateMany({
      where: { userId, deletedAt: null },
      data: { declaredShippingDays: saisie.days },
    });
    if (count === 0) throw ERREURS.BOUTIQUE_ABSENTE();
    const b = await db.shop.findFirstOrThrow({ where: { userId, deletedAt: null }, select: VUE });
    return vue(b);
  },

  /** La boutique de `userId`, ou 403 `BOUTIQUE_ABSENTE`. Appelée par toute route `/boutique/*`. */
  async exiger(db: PrismaClient, userId: string): Promise<{ readonly id: string }> {
    const b = await db.shop.findFirst({ where: { userId, deletedAt: null }, select: { id: true } });
    if (!b) throw ERREURS.BOUTIQUE_ABSENTE();
    return b;
  },
};
