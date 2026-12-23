/**
 * Les articles d'une boutique — F1.1 (RA-2 à RA-7, D2, D3, D5), F1.2 (RV-1 à RV-8),
 * F1.7 (RE-1 à RE-7)
 *
 * Un article naît en BROUILLON, avec une variante `taille_unique` et le
 * mouvement d'entrée de sa quantité — ou avec sa grille de variantes (F1.2).
 * Ses photos, téléversées avant, lui sont rattachées dans l'ordre reçu.
 */
import { article as contrat, category, decodeCursor, measure, type Page } from '@jp/contracts';
import { translate, type Language } from '@jp/i18n';
import { Prisma, type PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { enPage } from '../../plateforme/pagination.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { service as stock } from '../stock/index.js';
import { ERREURS } from './erreurs.js';
import { urlsPhoto } from './photos.js';
import { estUuid } from '../../plateforme/uuid.js';
import { fixerGrille } from './variantes.js';
import { promoDe } from './promotions.js';

/** Ce que la fiche lit en base — une seule forme, pour `lire` et `lister`. */
const SELECTION = {
  id: true,
  universeKey: true,
  name: true,
  description: true,
  priceAriary: true,
  // V2-2 (F1.9) — la promotion en cours.
  originalPriceAriary: true,
  promoEndsAt: true,
  status: true,
  categoryId: true,
  brand: true,
  material: true,
  createdAt: true,
  publishedAt: true,
  directPurchaseEnabled: true,
  clothingCondition: true,
  measurements: true,
  hasMeasurements: true,
  photos: { select: { id: true, storageKey: true }, orderBy: { position: 'asc' } },
  // F1.2 — les actives seulement : une archivée n'est plus dans la grille (RV-6).
  variantes: {
    where: { archivedAt: null },
    select: { id: true, taille: true, couleur: true, stockQuantity: true, reservedQuantity: true },
    orderBy: { createdAt: 'asc' },
  },
} as const satisfies Prisma.ArticleSelect;

type Ligne = Prisma.ArticleGetPayload<{ select: typeof SELECTION }>;

type LigneVariante = Ligne['variantes'][number];

/** RV-5 — rien de disponible (stock moins réservé). */
const varianteEpuisee = (v: LigneVariante) => v.stockQuantity - v.reservedQuantity <= 0;

/** R-A3 — épuisé : aucune variante active n'a de disponible. */
function epuiseDe(l: Pick<Ligne, 'variantes'>): boolean {
  return l.variantes.every(varianteEpuisee);
}

/** RV-8 — l'ordre de la grille de la vendeuse : taille, puis couleur. */
function dansLOrdre(variantes: readonly LigneVariante[]): LigneVariante[] {
  return [...variantes].sort(
    (a, b) =>
      contrat.comparerTailles(a.taille, b.taille) || a.couleur.localeCompare(b.couleur, 'fr'),
  );
}

/** RA-2 — la règle partagée avec l'écran. */
function manqueDe(l: Ligne): contrat.MissingField[] {
  return contrat.missingToPublish({
    photoCount: l.photos.length,
    name: l.name,
    priceAriary: l.priceAriary,
    categoryId: l.categoryId,
  });
}

function versFiche(stockage: Stockage, l: Ligne): contrat.ArticleOwn {
  return {
    id: l.id,
    universeKey: l.universeKey,
    name: l.name,
    description: l.description,
    priceAriary: l.priceAriary,
    status: l.status,
    categoryId: l.categoryId,
    brand: l.brand,
    material: l.material,
    photos: l.photos.map((p) => ({ id: p.id, urls: urlsPhoto(stockage, p.storageKey) })),
    variants: dansLOrdre(l.variantes).map((v) => ({
      id: v.id,
      size: v.taille,
      color: v.couleur,
      stock: v.stockQuantity,
      reserved: v.reservedQuantity,
      soldOut: varianteEpuisee(v),
    })),
    soldOut: epuiseDe(l),
    publishedAt: l.publishedAt?.toISOString() ?? null,
    directPurchase: l.directPurchaseEnabled,
    condition: l.clothingCondition,
    measurements: mesuresDe(l.measurements),
    measured: l.hasMeasurements,
    publishWarnings: [...contrat.avertissementsPublication({ photoCount: l.photos.length })],
    missingToPublish: manqueDe(l),
    promo: promoDe(l),
    createdAt: l.createdAt.toISOString(),
  };
}

/** C1 — la vignette « liste » de la première photo, jamais le détail. */
function versLigneListe(stockage: Stockage, l: Ligne): contrat.ArticleListItem {
  const premiere = l.photos[0];
  return {
    id: l.id,
    name: l.name,
    priceAriary: l.priceAriary,
    status: l.status,
    photo: premiere ? urlsPhoto(stockage, premiere.storageKey).list : null,
    stock: l.variantes.reduce((total, v) => total + v.stockQuantity, 0),
    soldOut: epuiseDe(l),
    missingToPublish: manqueDe(l),
    promo: promoDe(l),
  };
}

/**
 * F1.18 — les mesures lues en base, relues par le schéma : le `CHECK` en
 * garantit la forme, cette lecture en garantit le TYPE côté TypeScript. Une
 * valeur qui ne le passerait pas (impossible par la base) ne sort pas.
 */
export function mesuresDe(brut: unknown): measure.Measurements | null {
  const r = measure.MeasurementsSchema.safeParse(brut);
  return r.success ? measure.normaliser(r.data) : null;
}

/** F1.18 (RF-2) — les mesures conviennent au gabarit de la catégorie, sinon 400. */
function exigerMesures(
  categoryId: string | null,
  mesures: measure.Measurements | null,
  categorieChangee = false,
) {
  const probleme = measure.validerMesures(categoryId, mesures);
  if (probleme === null) return;
  const champs: Record<string, string> =
    probleme === 'sans_categorie'
      ? { measurements: 'sans_categorie' }
      : Object.fromEntries(Object.entries(probleme).map(([k, v]) => [`measurements.${k}`, v]));
  // Revue — refus venu d'un changement de catégorie : la catégorie est nommée
  // aussi, qu'un client sache quel champ corriger.
  if (categorieChangee) champs['categoryId'] = 'incompatible';
  throw ERREURS.MESURES_INVALIDES(champs);
}

/** R-Y1 — un univers fermé ne reçoit pas d'article. Lu en base : il s'ouvre sans déploiement. */
async function exigerUniversOuvert(db: Prisma.TransactionClient, cle: string) {
  const u = await db.universe.findUnique({ where: { key: cle }, select: { isOpen: true } });
  if (!u?.isOpen) throw ERREURS.UNIVERS_FERME();
}

/**
 * F1.7 (RE-6) — une FEUILLE de la liste de référence, de l'univers de
 * l'article. Lue dans le contrat (le seed l'a écrite en base) : une catégorie
 * inconnue, un groupe ou un autre univers est une faute de la requête, pas
 * une erreur de clé étrangère (500).
 */
function exigerCategorie(id: string | null | undefined, universeKey: string) {
  if (!id) return;
  if (!category.estFeuille(id, universeKey)) {
    throw erreurs.requeteInvalide({ categoryId: 'invalide' });
  }
}

/**
 * D3 — verrouille les photos citées, dans l'ordre de leurs identifiants (deux
 * créations concurrentes ne s'interbloquent pas). Chacune doit appartenir à
 * la boutique et être libre — ou déjà rattachée à `articleId`, pour une
 * modification. Sinon 409 `PHOTO_INDISPONIBLE`, la même réponse pour une
 * photo inconnue, d'une autre boutique ou rattachée ailleurs.
 */
async function verrouillerPhotos(
  tx: Prisma.TransactionClient,
  shopId: string,
  ids: readonly string[],
  articleId: string | null,
) {
  const tries = [...ids].sort();
  const lignes = await tx.$queryRaw<{ id: string; article_id: string | null }[]>`
    SELECT id, article_id FROM article_photo
     WHERE id = ANY(${tries}::uuid[]) AND shop_id = ${shopId}::uuid
     ORDER BY id
     FOR UPDATE`;
  const libres = lignes.filter((l) => l.article_id === null || l.article_id === articleId);
  if (libres.length !== ids.length) throw ERREURS.PHOTO_INDISPONIBLE();
}

/**
 * RA-5 — pose les photos de `articleId` dans l'ordre reçu. Celles qui ne sont
 * plus citées sont DÉTACHÉES, pas effacées : la boutique peut les reprendre.
 * L'unicité des positions est différée (migration F1.1) : l'échange de deux
 * photos passe dans la transaction.
 */
async function poserPhotos(
  tx: Prisma.TransactionClient,
  articleId: string,
  ids: readonly string[],
) {
  await tx.articlePhoto.updateMany({
    where: { articleId, id: { notIn: [...ids] } },
    data: { articleId: null, position: null },
  });
  for (const [position, id] of ids.entries()) {
    await tx.articlePhoto.update({ where: { id }, data: { articleId, position } });
  }
}

/** La ligne d'un article de `shopId`, ou 404 — un article d'une autre boutique n'existe pas. */
async function lireLigne(db: Prisma.TransactionClient, shopId: string, articleId: string) {
  const l = await db.article.findFirst({
    where: { id: articleId, shopId, deletedAt: null },
    select: SELECTION,
  });
  if (!l) throw erreurs.introuvable();
  return l;
}

/**
 * RA-4 — le nom provisoire d'un article express : « Article du 5 oct.
 * 14:32 », à l'heure de Madagascar. Vrai et daté : la boutique le retrouve
 * dans sa liste après le direct.
 */
export function nomProvisoire(maintenant: Date, langue: Language): string {
  const locale = langue === 'en' ? 'en-GB' : 'fr-FR';
  const options = { timeZone: 'Indian/Antananarivo' } as const;
  // Le jour et l'heure formatés séparément puis joints par une espace : le
  // format combiné d'`Intl` change de ponctuation d'une version d'ICU à
  // l'autre (« 5 oct., 14:32 »), et ce nom reste dans la fiche.
  const jour = new Intl.DateTimeFormat(locale, { ...options, day: 'numeric', month: 'short' });
  const heure = new Intl.DateTimeFormat(locale, { ...options, hour: '2-digit', minute: '2-digit' });
  const date = `${jour.format(maintenant)} ${heure.format(maintenant)}`;
  return translate('catalogue.provisional_name', langue, { date }).slice(0, contrat.NAME_MAX);
}

/** Taille d'une page de « Mes articles ». */
const TAILLE_PAGE = 20;

/** La saisie commune à la création complète et express. */
interface Creation {
  readonly universeKey: string;
  readonly name: string;
  readonly priceAriary: number;
  readonly photoIds: readonly string[];
  /** RV-7 — la quantité d'une variante `taille_unique`… */
  readonly quantity?: number | undefined;
  /** …ou la grille (F1.2). Le schéma garantit l'une ou l'autre. */
  readonly variants?: readonly contrat.VariantCell[] | undefined;
  readonly description?: string | undefined;
  readonly categoryId?: string | undefined;
  readonly brand?: string | undefined;
  readonly material?: string | undefined;
  /** F1.18 (RF-1, RF-2) — facultatifs. */
  readonly condition?: contrat.ClothingCondition | undefined;
  readonly measurements?: measure.Measurements | undefined;
}

/**
 * RA-2, RA-4 — dans la transaction de l'appelant : univers ouvert → photos
 * verrouillées → article en brouillon → photos posées dans l'ordre →
 * variante `taille_unique` et entrée en stock (RA-7), ou la grille (F1.2,
 * RV-7). Rend l'identifiant du nouvel article.
 */
async function creerDans(
  tx: Prisma.TransactionClient,
  shopId: string,
  auteurId: string,
  saisie: Creation,
): Promise<string> {
  await exigerUniversOuvert(tx, saisie.universeKey);
  exigerCategorie(saisie.categoryId, saisie.universeKey);
  exigerMesures(saisie.categoryId ?? null, saisie.measurements ?? null);
  await verrouillerPhotos(tx, shopId, saisie.photoIds, null);
  const a = await tx.article.create({
    data: {
      shopId,
      universeKey: saisie.universeKey,
      name: saisie.name,
      description: saisie.description ?? null,
      priceAriary: saisie.priceAriary,
      categoryId: saisie.categoryId ?? null,
      brand: saisie.brand ?? null,
      material: saisie.material ?? null,
      clothingCondition: saisie.condition ?? null,
      ...(measure.normaliser(saisie.measurements)
        ? { measurements: measure.normaliser(saisie.measurements)! }
        : {}),
    },
    select: { id: true },
  });
  await poserPhotos(tx, a.id, saisie.photoIds);
  if (saisie.variants) {
    await fixerGrille(tx, a.id, auteurId, saisie.variants);
  } else {
    const v = await tx.variant.create({ data: { articleId: a.id }, select: { id: true } });
    await stock.entree(tx, v.id, saisie.quantity ?? 0, auteurId, 'creation');
  }
  return a.id;
}

/**
 * V2-2 — verrouille la ligne d'un article de `shopId` et rend ses colonnes
 * de prix, ou 404. Le verrou sérialise promotion, modification et balayage.
 */
async function verrouillerPrix(tx: Prisma.TransactionClient, shopId: string, articleId: string) {
  const trouve = await tx.$queryRaw<
    { price_ariary: number; original_price_ariary: number | null; promo_ends_at: Date | null }[]
  >`
    SELECT price_ariary, original_price_ariary, promo_ends_at FROM article
     WHERE id = ${articleId}::uuid AND shop_id = ${shopId}::uuid AND deleted_at IS NULL
     FOR UPDATE`;
  const actuel = trouve[0];
  if (!actuel) throw erreurs.introuvable();
  return actuel;
}

/** Une transaction de lot : trente articles et leurs écritures tiennent dans le délai. */
const OPTIONS_LOT = { timeout: 30_000 } as const;

export const articles = {
  async creer(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    auteurId: string,
    saisie: Creation,
  ): Promise<contrat.ArticleOwn> {
    const ligne = await db.$transaction(async (tx) => {
      const id = await creerDans(tx, shopId, auteurId, saisie);
      return lireLigne(tx, shopId, id);
    });
    return versFiche(stockage, ligne);
  },

  /**
   * V2-2 (F1.3) — un brouillon par photo, dans UNE transaction : tout le lot
   * ou rien. Le nom provisoire porte le rang (« … · 7 ») : trente fiches du
   * même nom ne se distingueraient pas dans « Mes articles ». Rejoué sous la
   * même clé, l'envoi rend le même lot (idempotence, à la route) ; sans
   * elle, les photos déjà rattachées refusent un doublon (D3).
   */
  async creerLot(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    auteurId: string,
    saisie: contrat.ArticleBatch,
    langue: Language,
    maintenant: Date = new Date(),
  ): Promise<contrat.ArticleBatchResult> {
    const nom = nomProvisoire(maintenant, langue);
    const lignes = await db.$transaction(async (tx) => {
      // D3 — toutes les photos d'un coup, dans l'ordre des identifiants.
      await verrouillerPhotos(tx, shopId, saisie.photoIds, null);
      const ids: string[] = [];
      for (const [k, photoId] of saisie.photoIds.entries()) {
        ids.push(
          await creerDans(tx, shopId, auteurId, {
            universeKey: saisie.universeKey,
            name: `${nom} · ${k + 1}`.slice(0, contrat.NAME_MAX),
            priceAriary: saisie.priceAriary,
            photoIds: [photoId],
            quantity: saisie.quantity,
          }),
        );
      }
      return Promise.all(ids.map((id) => lireLigne(tx, shopId, id)));
    }, OPTIONS_LOT);
    return { articles: lignes.map((l) => versFiche(stockage, l)) };
  },

  /**
   * V2-2 (F1.8) — une copie en BROUILLON, jamais en ligne (un doublon sans
   * stock serait en vente) : la fiche, les mesures, la grille à zéro, et les
   * photos RÉFÉRENCÉES — de nouvelles lignes `article_photo` sur les mêmes
   * fichiers, rien n'est recopié dans le stockage. Le prix est celui d'avant
   * une éventuelle promotion : la copie n'en hérite pas.
   */
  async dupliquer(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    auteurId: string,
    articleId: string,
  ): Promise<contrat.ArticleOwn> {
    if (!estUuid(articleId)) throw erreurs.introuvable();
    const ligne = await db.$transaction(async (tx) => {
      const source = await tx.article.findFirst({
        where: { id: articleId, shopId, deletedAt: null },
        select: {
          universeKey: true,
          name: true,
          description: true,
          priceAriary: true,
          originalPriceAriary: true,
          categoryId: true,
          brand: true,
          material: true,
          clothingCondition: true,
          measurements: true,
          attributes: true,
          directPurchaseEnabled: true,
          saleType: true,
          oneOfAKind: true,
          photos: { select: { storageKey: true }, orderBy: { position: 'asc' } },
          variantes: { where: { archivedAt: null }, select: { taille: true, couleur: true } },
        },
      });
      if (!source) throw erreurs.introuvable();
      await exigerUniversOuvert(tx, source.universeKey);
      const copie = await tx.article.create({
        data: {
          shopId,
          universeKey: source.universeKey,
          name: source.name,
          description: source.description,
          priceAriary: source.originalPriceAriary ?? source.priceAriary,
          categoryId: source.categoryId,
          brand: source.brand,
          material: source.material,
          clothingCondition: source.clothingCondition,
          directPurchaseEnabled: source.directPurchaseEnabled,
          saleType: source.saleType,
          oneOfAKind: source.oneOfAKind,
          ...(source.measurements !== null ? { measurements: source.measurements } : {}),
          ...(source.attributes !== null ? { attributes: source.attributes } : {}),
        },
        select: { id: true },
      });
      for (const [position, p] of source.photos.entries()) {
        await tx.articlePhoto.create({
          data: { shopId, articleId: copie.id, position, storageKey: p.storageKey },
        });
      }
      const cases = source.variantes.map((v) => ({
        size: v.taille,
        color: v.couleur,
        quantity: 0,
      }));
      // Un article sans variante active n'existe pas (F1.2) ; la garde rend
      // quand même une copie vendable plus tard.
      await fixerGrille(
        tx,
        copie.id,
        auteurId,
        cases.length > 0 ? cases : [{ size: contrat.SIZE_ONE, color: '', quantity: 0 }],
      );
      return lireLigne(tx, shopId, copie.id);
    });
    return versFiche(stockage, ligne);
  },

  /**
   * V2-2 (F1.9, RB7) — lance ou change la promotion. Le prix barré est le
   * prix d'AVANT : celui de l'article hors promotion, ou celui déjà barré si
   * une promotion court (la changer ne déplace pas la référence).
   */
  async lancerPromo(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    articleId: string,
    saisie: contrat.ArticlePromoSet,
    maintenant: Date = new Date(),
  ): Promise<contrat.ArticleOwn> {
    if (!estUuid(articleId)) throw erreurs.introuvable();
    const fin = new Date(saisie.endsAt);
    const ligne = await db.$transaction(async (tx) => {
      const actuel = await verrouillerPrix(tx, shopId, articleId);
      const probleme = contrat.problemeFinPromo(fin, maintenant);
      if (probleme) throw erreurs.requeteInvalide({ endsAt: probleme });
      const origine = actuel.original_price_ariary ?? actuel.price_ariary;
      const prix = contrat.problemePromo(origine, saisie.priceAriary);
      if (prix) throw erreurs.requeteInvalide({ priceAriary: prix });
      await tx.article.update({
        where: { id: articleId },
        data: {
          priceAriary: saisie.priceAriary,
          originalPriceAriary: origine,
          promoEndsAt: fin,
          // V2-10 — la promotion de l'article prend la place de celle de la boutique.
          promotionId: null,
        },
      });
      return lireLigne(tx, shopId, articleId);
    });
    return versFiche(stockage, ligne);
  },

  /** V2-2 (R-U11) — arrête la promotion : le prix d'avant revient. Sans promotion, rien ne change. */
  async arreterPromo(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    articleId: string,
  ): Promise<contrat.ArticleOwn> {
    if (!estUuid(articleId)) throw erreurs.introuvable();
    const ligne = await db.$transaction(async (tx) => {
      const actuel = await verrouillerPrix(tx, shopId, articleId);
      if (actuel.original_price_ariary !== null) {
        await tx.article.update({
          where: { id: articleId },
          data: {
            priceAriary: actuel.original_price_ariary,
            originalPriceAriary: null,
            promoEndsAt: null,
            promotionId: null,
          },
        });
      }
      return lireLigne(tx, shopId, articleId);
    });
    return versFiche(stockage, ligne);
  },

  /** RA-4 — trois champs ; le nom est provisoire, le reste se complète après le direct. */
  async creerExpress(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    auteurId: string,
    saisie: contrat.ArticleExpress,
    langue: Language,
    maintenant: Date = new Date(),
  ): Promise<contrat.ArticleOwn> {
    return articles.creer(db, stockage, shopId, auteurId, {
      universeKey: saisie.universeKey,
      name: nomProvisoire(maintenant, langue),
      priceAriary: saisie.priceAriary,
      photoIds: [saisie.photoId],
      quantity: saisie.quantity,
    });
  },

  async lire(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    articleId: string,
  ): Promise<contrat.ArticleOwn> {
    if (!estUuid(articleId)) throw erreurs.introuvable();
    return versFiche(stockage, await lireLigne(db, shopId, articleId));
  },

  /**
   * « Mes articles », du plus récent au plus ancien. Le curseur porte le
   * dernier identifiant vu : les identifiants (UUID v7) suivent l'ordre de
   * création. Un curseur illisible rend la première page.
   */
  async lister(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    curseur: string | undefined,
  ): Promise<Page<contrat.ArticleListItem>> {
    const position = curseur ? decodeCursor(curseur) : null;
    const apres =
      position && typeof position['i'] === 'string' && estUuid(position['i'])
        ? position['i']
        : null;
    const lot = await db.article.findMany({
      where: { shopId, deletedAt: null, ...(apres ? { id: { lt: apres } } : {}) },
      orderBy: { id: 'desc' },
      take: TAILLE_PAGE + 1,
      select: SELECTION,
    });
    const page = enPage(lot, TAILLE_PAGE, (l) => ({ i: l.id }));
    return {
      elements: page.elements.map((l) => versLigneListe(stockage, l)),
      curseurSuivant: page.curseurSuivant,
    };
  },

  /**
   * F1.2 (D1, D4) — remplace la grille de l'article : article verrouillé (il
   * est à `shopId`, sinon 404), puis `fixerGrille`. Une variante réservée
   * sous sa cible ou retirée : 409 `VARIANTE_RESERVEE`, rien n'est écrit.
   */
  async fixerGrille(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    auteurId: string,
    articleId: string,
    grille: contrat.VariantGrid,
  ): Promise<contrat.ArticleOwn> {
    if (!estUuid(articleId)) throw erreurs.introuvable();
    const ligne = await db.$transaction(async (tx) => {
      const trouve = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM article
         WHERE id = ${articleId}::uuid AND shop_id = ${shopId}::uuid AND deleted_at IS NULL
         FOR UPDATE`;
      if (!trouve[0]) throw erreurs.introuvable();
      await fixerGrille(tx, articleId, auteurId, grille.variants);
      return lireLigne(tx, shopId, articleId);
    });
    return versFiche(stockage, ligne);
  },

  /**
   * F1.7 (RE-2, RE-3, RE-4, D3) — porte l'article à l'état `vers`, sous le
   * verrou de sa ligne. Rester dans son état ne change rien. Mettre en ligne
   * exige une fiche complète et un univers ouvert ; la PREMIÈRE mise en ligne
   * date l'article (`premiere`), une suivante garde la date d'origine.
   */
  async changerEtat(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    articleId: string,
    vers: contrat.ArticleStatusChange['status'],
  ): Promise<{ readonly fiche: contrat.ArticleOwn; readonly premiere: boolean }> {
    if (!estUuid(articleId)) throw erreurs.introuvable();
    let premiere = false;
    const ligne = await db.$transaction(async (tx) => {
      const trouve = await tx.$queryRaw<
        { status: contrat.ArticleStatus; universe_key: string; published_at: Date | null }[]
      >`
        SELECT status, universe_key, published_at FROM article
         WHERE id = ${articleId}::uuid AND shop_id = ${shopId}::uuid AND deleted_at IS NULL
         FOR UPDATE`;
      const actuel = trouve[0];
      if (!actuel) throw erreurs.introuvable();
      if (actuel.status === vers) return lireLigne(tx, shopId, articleId);
      if (!contrat.peutPasser(actuel.status, vers)) throw ERREURS.TRANSITION_INTERDITE();
      if (vers === 'online') {
        const manque = manqueDe(await lireLigne(tx, shopId, articleId));
        if (manque.length > 0) throw ERREURS.ARTICLE_INCOMPLET(manque);
        await exigerUniversOuvert(tx, actuel.universe_key);
        premiere = actuel.published_at === null;
      }
      await tx.article.update({
        where: { id: articleId },
        data: { status: vers, ...(premiere ? { publishedAt: new Date() } : {}) },
      });
      return lireLigne(tx, shopId, articleId);
    });
    return { fiche: versFiche(stockage, ligne), premiere };
  },

  /** Modifie un article de `shopId` ; `null` efface un facultatif. Les photos sont reposées dans l'ordre reçu. */
  async modifier(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    articleId: string,
    patch: contrat.ArticlePatch,
  ): Promise<contrat.ArticleOwn> {
    if (!estUuid(articleId)) throw erreurs.introuvable();
    const ligne = await db.$transaction(async (tx) => {
      const trouve = await tx.$queryRaw<
        {
          universe_key: string;
          status: contrat.ArticleStatus;
          category_id: string | null;
          measurements: unknown;
          price_ariary: number;
          original_price_ariary: number | null;
        }[]
      >`
        SELECT universe_key, status, category_id, measurements, price_ariary,
               original_price_ariary FROM article
         WHERE id = ${articleId}::uuid AND shop_id = ${shopId}::uuid AND deleted_at IS NULL
         FOR UPDATE`;
      const actuel = trouve[0];
      if (!actuel) throw erreurs.introuvable();
      // V2-2 (F1.9) — pendant une promotion, le prix se change par la
      // promotion : un autre prix ici ferait mentir le prix barré. Le même
      // prix renvoyé (la fiche entière enregistrée) passe.
      if (
        patch.priceAriary !== undefined &&
        actuel.original_price_ariary !== null &&
        patch.priceAriary !== actuel.price_ariary
      ) {
        throw ERREURS.PROMOTION_EN_COURS();
      }
      exigerCategorie(patch.categoryId, actuel.universe_key);
      // RE-7 — un article en ligne reste complet : sa catégorie ne s'efface pas.
      if (patch.categoryId === null && actuel.status === 'online') {
        throw ERREURS.ARTICLE_INCOMPLET(['category']);
      }
      // F1.18 (RF-2) — la paire FINALE (catégorie, mesures) est revalidée dès
      // que l'une des deux change : une nouvelle catégorie peut ne plus
      // accepter les mesures en place.
      if (patch.categoryId !== undefined || patch.measurements !== undefined) {
        exigerMesures(
          patch.categoryId !== undefined ? patch.categoryId : actuel.category_id,
          patch.measurements !== undefined ? patch.measurements : mesuresDe(actuel.measurements),
          patch.categoryId !== undefined && patch.categoryId !== actuel.category_id,
        );
      }
      if (patch.photoIds) {
        await verrouillerPhotos(tx, shopId, patch.photoIds, articleId);
        await poserPhotos(tx, articleId, patch.photoIds);
      }
      const data: Prisma.ArticleUncheckedUpdateInput = {};
      if (patch.name !== undefined) data.name = patch.name;
      if (patch.priceAriary !== undefined) data.priceAriary = patch.priceAriary;
      if (patch.description !== undefined) data.description = patch.description;
      if (patch.categoryId !== undefined) data.categoryId = patch.categoryId;
      if (patch.brand !== undefined) data.brand = patch.brand;
      if (patch.material !== undefined) data.material = patch.material;
      if (patch.directPurchase !== undefined) data.directPurchaseEnabled = patch.directPurchase;
      if (patch.condition !== undefined) data.clothingCondition = patch.condition;
      if (patch.measurements !== undefined) {
        // `{}` ou `null` efface ; `has_measurements` suit (déclencheur).
        data.measurements = measure.normaliser(patch.measurements) ?? Prisma.DbNull;
      }
      if (Object.keys(data).length > 0) {
        await tx.article.update({ where: { id: articleId }, data });
      }
      return lireLigne(tx, shopId, articleId);
    });
    return versFiche(stockage, ligne);
  },
};
