/**
 * Les données de démonstration — deux boutiques vérifiées, leurs articles, une
 * acheteuse (revue UX, lot C).
 *
 * Sans elles, l'application installée sur un téléphone n'a rien à montrer :
 * `pnpm db:seed` ne sème que les paramètres. Ici, rien n'est écrit à la main en
 * SQL sauf ce que seule l'équipe fait en vrai (la vérification de la boutique) :
 * chaque boutique, photo et article passe par **les routes de l'API**, appelées
 * en mémoire (`app.inject`). Les contrats, les états d'article (F1.7), le stock
 * (F1.6) et les photos réduites en trois WebP (D2) sont donc ceux du vrai
 * parcours, pas une copie qui divergerait.
 *
 * **Rejouable** : une boutique qui a déjà des articles est laissée telle quelle.
 * **Refusé en production** : ces comptes et ces numéros sont fictifs.
 */
import sharp from 'sharp';
import type { FastifyInstance } from 'fastify';
import { article, category, HEADERS, shipping } from '@jp/contracts';
import type { PrismaClient } from '../genere/prisma/client.js';
import { creerServeur } from '../plateforme/serveur.js';
import { Limiteur } from '../plateforme/debit.js';
import { ouvrirSession } from '../plateforme/auth.js';
import type { Stockage } from '../plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../modules/catalogue/routes.js';
import { enregistrerRoutesLivraison } from '../modules/livraison/routes.js';

/** Le dessin posé sur la photo — une silhouette blanche, pas une fausse photo. */
type Forme = 'robe' | 'haut' | 'chemise' | 'sac' | 'chaussure' | 'bijou' | 'lamba';

interface ArticleDemo {
  readonly nom: string;
  readonly prix: number;
  /** [catégorie mère, feuille], en français, comme dans `CATEGORIES`. */
  readonly categorie: readonly [string, string];
  readonly etat: article.ClothingCondition;
  readonly description: string;
  readonly forme: Forme;
  readonly fond: string;
  /** Une grille de tailles, ou une quantité pour une taille unique. */
  readonly tailles: readonly { readonly taille: string; readonly quantite: number }[] | number;
  /** V2-2 (F1.9) — un prix promotionnel pendant sept jours : le prix barré à l'écran. */
  readonly promo?: number;
}

interface BoutiqueDemo {
  readonly email: string;
  readonly prenom: string;
  readonly nom: string;
  readonly description: string;
  readonly msisdn: string;
  readonly delaiJours: number;
  /** Le tarif de livraison pour chaque zone, en ariary. */
  readonly tarif: number;
  readonly articles: readonly ArticleDemo[];
}

export const DEMO: {
  readonly boutiques: readonly BoutiqueDemo[];
  readonly acheteuse: { readonly email: string; readonly prenom: string };
} = {
  boutiques: [
    {
      email: 'tiana@demo.jp.test',
      prenom: 'Tiana',
      nom: 'Atelier Tiana',
      description:
        'Robes et hauts cousus à Antananarivo. Tissus choisis au marché d’Analakely, finitions à la main.',
      msisdn: '+261340000101',
      delaiJours: 2,
      tarif: 3_000,
      articles: [
        {
          nom: 'Robe portefeuille en lin',
          prix: 85_000,
          promo: 68_000,
          categorie: ['Femme', 'Robes'],
          etat: 'new_with_tags',
          description: 'Lin lavé, ceinture à nouer. Coupe ample, longueur genou.',
          forme: 'robe',
          fond: '#C96F53',
          tailles: [
            { taille: 'S', quantite: 2 },
            { taille: 'M', quantite: 3 },
            { taille: 'L', quantite: 1 },
          ],
        },
        {
          nom: 'Robe longue imprimée',
          prix: 120_000,
          categorie: ['Femme', 'Robes'],
          etat: 'new_with_tags',
          description: 'Coton imprimé, manches courtes, poches cachées.',
          forme: 'robe',
          fond: '#3E6C8F',
          tailles: [
            { taille: 'M', quantite: 2 },
            { taille: 'L', quantite: 2 },
          ],
        },
        {
          nom: 'Haut brodé manches bouffantes',
          prix: 45_000,
          categorie: ['Femme', 'Hauts'],
          etat: 'new_with_tags',
          description: 'Broderie ton sur ton au col. Se porte rentré ou sur un pantalon.',
          forme: 'haut',
          fond: '#E3B23C',
          tailles: [
            { taille: 'S', quantite: 1 },
            { taille: 'M', quantite: 2 },
          ],
        },
        {
          nom: 'Lamba de cérémonie',
          prix: 150_000,
          categorie: ['Femme', 'Tenues traditionnelles'],
          etat: 'excellent',
          description: 'Soie sauvage, franges nouées. Porté une fois.',
          forme: 'lamba',
          fond: '#8C5E7A',
          tailles: 1,
        },
        {
          nom: 'Sac cabas en raphia',
          prix: 38_000,
          categorie: ['Accessoires', 'Sacs'],
          etat: 'new_with_tags',
          description: 'Raphia tressé à Ambositra, anses en cuir.',
          forme: 'sac',
          fond: '#B08D57',
          tailles: 4,
        },
        {
          nom: 'Collier perles de corne',
          prix: 22_000,
          categorie: ['Accessoires', 'Bijoux'],
          etat: 'new_with_tags',
          description: 'Corne de zébu polie, fermoir en laiton.',
          forme: 'bijou',
          fond: '#5B7F6A',
          tailles: 5,
        },
      ],
    },
    {
      email: 'rado@demo.jp.test',
      prenom: 'Rado',
      nom: 'Rado Style',
      description: 'Chemises, pantalons et baskets pour homme. Seconde main triée, état contrôlé.',
      msisdn: '+261330000202',
      delaiJours: 3,
      tarif: 4_000,
      articles: [
        {
          nom: 'Chemise en jean délavé',
          prix: 32_000,
          categorie: ['Homme', 'Chemises et t-shirts'],
          etat: 'good',
          description: 'Jean léger, boutons pression. Légères marques d’usure au col.',
          forme: 'chemise',
          fond: '#4A6FA5',
          tailles: [
            { taille: 'M', quantite: 1 },
            { taille: 'L', quantite: 1 },
          ],
        },
        {
          nom: 'T-shirt coton bio',
          prix: 18_000,
          categorie: ['Homme', 'Chemises et t-shirts'],
          etat: 'new_with_tags',
          description: 'Coton épais, col rond. Lavable à 40°.',
          forme: 'haut',
          fond: '#2F4858',
          tailles: [
            { taille: 'M', quantite: 4 },
            { taille: 'L', quantite: 3 },
            { taille: 'XL', quantite: 2 },
          ],
        },
        {
          nom: 'Baskets blanches cuir',
          prix: 65_000,
          categorie: ['Chaussures', 'Chaussures homme'],
          etat: 'excellent',
          description: 'Cuir lisse, semelle intacte. Portées trois fois.',
          forme: 'chaussure',
          fond: '#9AA5B1',
          tailles: [
            { taille: '41', quantite: 1 },
            { taille: '42', quantite: 1 },
          ],
        },
        {
          nom: 'Veste de travail en toile',
          prix: 55_000,
          categorie: ['Homme', 'Vestes'],
          etat: 'good',
          description: 'Toile épaisse, quatre poches. Une couture reprise à la manche.',
          forme: 'chemise',
          fond: '#6B4F3A',
          tailles: [{ taille: 'L', quantite: 1 }],
        },
      ],
    },
  ],
  acheteuse: { email: 'hanta@demo.jp.test', prenom: 'Hanta' },
};

const DESSINS: Readonly<Record<Forme, string>> = {
  robe: 'M200 90h112l-14 60 70 290H144l70-290z M228 90c8 22 48 22 56 0',
  haut: 'M170 120l60-30h52l60 30 50 70-50 30-20-25v205H190V195l-20 25-50-30z',
  chemise: 'M175 110l55-25 26 40 26-40 55 25 45 90-45 20-12-28v228H187V192l-12 28-45-20z',
  sac: 'M140 200h232l-22 220H162z M200 200v-40a56 56 0 0 1 112 0v40',
  chaussure:
    'M110 330c0-60 40-110 90-110 30 60 110 80 200 90 20 4 20 60 0 60H130c-12 0-20-10-20-40z',
  bijou: 'M256 140a110 110 0 1 0 0.1 0 M256 330a24 24 0 1 0 0.1 0',
  lamba:
    'M150 110h212v290H150z M150 400l-10 40m40-40-6 40m40-40-2 40m40-40 2 40m40-40 6 40m40-40 10 40',
};

/** Une image carrée 1024 × 1024 : un aplat et une silhouette, en PNG. */
export async function photoDemo(forme: Forme, fond: string): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${fond}"/>
  <path d="${DESSINS[forme]}" fill="none" stroke="#FFFFFF" stroke-opacity="0.9" stroke-width="14" stroke-linejoin="round" stroke-linecap="round"/>
</svg>`;
  return sharp(Buffer.from(svg)).resize(1024, 1024).png().toBuffer();
}

function categorieId(mere: string, feuille: string): string {
  const parent = category.CATEGORIES.find((x) => x.parentId === null && x.fr === mere);
  const c = category.CATEGORIES.find((x) => x.parentId === parent?.id && x.fr === feuille);
  if (!c) throw new Error(`Catégorie de démo inconnue : ${mere} › ${feuille}`);
  return c.id;
}

export interface BilanDemo {
  readonly boutiquesCreees: number;
  readonly boutiquesInchangees: number;
  readonly articles: number;
}

/** Un appel à l'API en mémoire ; lève avec le corps si la réponse n'est pas un succès. */
async function appeler(
  app: FastifyInstance,
  jeton: string,
  methode: 'GET' | 'POST' | 'PUT' | 'PATCH',
  url: string,
  corps?: unknown,
): Promise<unknown> {
  const binaire = Buffer.isBuffer(corps);
  const r = await app.inject({
    method: methode,
    url,
    headers: {
      authorization: `Bearer ${jeton}`,
      [HEADERS.idempotency]: crypto.randomUUID(),
      ...(binaire ? { 'content-type': 'image/png' } : {}),
    },
    ...(corps !== undefined
      ? binaire
        ? { payload: corps }
        : { payload: corps as Record<string, unknown> }
      : {}),
  });
  if (r.statusCode >= 300) throw new Error(`${methode} ${url} → ${r.statusCode} ${r.body}`);
  return r.body ? (JSON.parse(r.body) as unknown) : null;
}

async function compte(db: PrismaClient, email: string, prenom: string): Promise<string> {
  const u = await db.user.upsert({
    where: { email },
    create: { email, firstName: prenom },
    update: {},
    select: { id: true },
  });
  return u.id;
}

/**
 * Sème la démonstration. `stockage` : celui de l'API (disque en développement),
 * pour que les photos soient servies là où l'application les cherche.
 */
export async function semerDemo(db: PrismaClient, stockage: Stockage): Promise<BilanDemo> {
  const limiteur = new Limiteur();
  const app = await creerServeur({
    db,
    journaux: false,
    modules: (f, p) => {
      enregistrerRoutesCatalogue(f, p, limiteur, stockage);
      enregistrerRoutesLivraison(f, p, limiteur);
    },
  });
  await app.ready();

  let boutiquesCreees = 0;
  let boutiquesInchangees = 0;
  let nbArticles = 0;
  try {
    await compte(db, DEMO.acheteuse.email, DEMO.acheteuse.prenom);

    for (const b of DEMO.boutiques) {
      const userId = await compte(db, b.email, b.prenom);
      const existante = await db.shop.findUnique({
        where: { userId },
        select: { id: true, _count: { select: { articles: true } } },
      });
      if (existante && existante._count.articles > 0) {
        boutiquesInchangees++;
        continue;
      }
      const { jetonAcces: jeton } = await ouvrirSession(db, { userId, device: 'semis de démo' });

      const shop = (await appeler(app, jeton, 'POST', article.PATHS.boutique, {
        name: b.nom,
      })) as { id: string };
      await appeler(app, jeton, 'PATCH', article.PATHS.boutique, { description: b.description });
      await appeler(app, jeton, 'PUT', shipping.PATHS.delaiDeclare, { days: b.delaiJours });
      await appeler(app, jeton, 'PUT', shipping.PATHS.tarifs, {
        rates: shipping.ZONES_LIVRAISON.map((z) => ({ zoneId: z.id, amountAriary: b.tarif })),
      });
      // Ce que l'équipe fait après la vérification d'identité (F0.6) : en
      // démonstration, posé directement — il n'y a personne à vérifier.
      await db.shop.update({
        where: { id: shop.id },
        data: { verificationStatus: 'verified', mobileMoneyMsisdn: b.msisdn },
      });

      for (const a of b.articles) {
        const photo = (await appeler(
          app,
          jeton,
          'POST',
          article.PATHS.photos,
          await photoDemo(a.forme, a.fond),
        )) as { id: string };
        const fiche = (await appeler(app, jeton, 'POST', article.PATHS.articles, {
          universeKey: 'mode',
          name: a.nom,
          priceAriary: a.prix,
          photoIds: [photo.id],
          description: a.description,
          categoryId: categorieId(a.categorie[0], a.categorie[1]),
          condition: a.etat,
          ...(typeof a.tailles === 'number'
            ? { quantity: a.tailles }
            : {
                variants: a.tailles.map((t) => ({ size: t.taille, quantity: t.quantite })),
              }),
        })) as { id: string };
        await appeler(app, jeton, 'PATCH', article.PATHS.statut(fiche.id), { status: 'online' });
        if (a.promo) {
          await appeler(app, jeton, 'PUT', article.PATHS.promotion(fiche.id), {
            priceAriary: a.promo,
            endsAt: new Date(Date.now() + 7 * 24 * 3_600_000).toISOString(),
          });
        }
        nbArticles++;
      }
      boutiquesCreees++;
    }
  } finally {
    await app.close();
  }
  return { boutiquesCreees, boutiquesInchangees, articles: nbArticles };
}
