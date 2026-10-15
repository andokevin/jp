/**
 * Catalogue — déclaration des routes
 *
 * Validation Zod depuis `@jp/contracts`. **Aucune logique métier ici** :
 * une route lit la requête, appelle le service, met en forme la réponse.
 *
 * Toutes exigent un compte (liste blanche F0.10 : rien à déclarer), et toute
 * route `/boutique/*` lit la boutique DEPUIS LA SESSION (`boutique.exiger`) :
 * le `shop_id` ne vient jamais de l'adresse ni du corps.
 */
import { createHash } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  article as contrat,
  category as contratCategorie,
  HEADERS,
  idempotencyKeySchema,
  stock as contratStock,
} from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { PUBLIQUE } from '../../plateforme/acces.js';
import { exigerIdentite } from '../../plateforme/auth.js';
import { contexte } from '../../plateforme/contexte.js';
import type { Limiteur } from '../../plateforme/debit.js';
import { REGLES } from '../../plateforme/debit.js';
import { champsFautifs, erreurs } from '../../plateforme/erreurs.js';
import { executerUneSeuleFois } from '../../plateforme/idempotence.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { articles } from './articles.js';
import { boutique } from './boutique.js';
import { televerser } from './photos.js';
import { stockBoutique } from './stock.js';

/** Les routes du domaine. Remplies au fil des fonctionnalités. */
export const routes = [
  { methode: 'GET', chemin: contrat.PATHS.boutique, quoi: 'Ma boutique (F1.1)' },
  { methode: 'POST', chemin: contrat.PATHS.boutique, quoi: 'Ouvrir ma boutique (F1.1)' },
  { methode: 'POST', chemin: contrat.PATHS.photos, quoi: 'Envoyer une photo d’article (F1.1)' },
  { methode: 'GET', chemin: contrat.PATHS.articles, quoi: 'Mes articles (F1.1)' },
  { methode: 'POST', chemin: contrat.PATHS.articles, quoi: 'Créer un article (F1.1)' },
  {
    methode: 'POST',
    chemin: contrat.PATHS.express,
    quoi: 'Créer un article en trois champs, en direct (F1.1)',
  },
  { methode: 'GET', chemin: contrat.PATHS.article, quoi: 'Un de mes articles (F1.1)' },
  { methode: 'PATCH', chemin: contrat.PATHS.article, quoi: 'Modifier un de mes articles (F1.1)' },
  {
    methode: 'PUT',
    chemin: contrat.PATHS.grille,
    quoi: 'Remplacer la grille de variantes d’un article (F1.2)',
  },
  {
    methode: 'PATCH',
    chemin: contrat.PATHS.statut(),
    quoi: 'Mettre en ligne, masquer, repasser en brouillon (F1.7)',
  },
  {
    methode: 'GET',
    chemin: contratCategorie.PATHS.categories,
    quoi: 'Les catégories de référence d’un univers, public (F1.7)',
  },
  {
    methode: 'GET',
    chemin: contratStock.PATHS.stock,
    quoi: 'Mon stock, le plus bas d’abord (F1.6)',
  },
  {
    methode: 'PUT',
    chemin: contratStock.PATHS.variante,
    quoi: 'Corriger la quantité d’une variante, avec un motif (F1.6)',
  },
  {
    methode: 'PUT',
    chemin: contratStock.PATHS.seuil,
    quoi: 'Le seuil d’alerte d’une variante (F1.6)',
  },
  {
    methode: 'GET',
    chemin: contratStock.PATHS.mouvements,
    quoi: 'L’historique d’une variante (F1.6)',
  },
] as const;

/** RB10 — la clé d'idempotence, lue avant le corps : son absence est un défaut du client. */
function lireCle(req: FastifyRequest): string {
  const brut = req.headers[HEADERS.idempotency.toLowerCase()];
  const parse = idempotencyKeySchema.safeParse(typeof brut === 'string' ? brut : undefined);
  if (!parse.success) throw erreurs.cleIdempotenceManquante();
  return parse.data;
}

async function exigerDebit(limiteur: Limiteur, cle: string) {
  const verdict = await limiteur.verifier(cle, REGLES.ecriture);
  if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
}

/** L'identifiant de `:id`, tel quel : `articles.*` répond 404 à ce qui n'est pas un UUID. */
const idDe = (req: FastifyRequest) => (req.params as { id: string }).id;

export function enregistrerRoutesCatalogue(
  app: FastifyInstance,
  db: PrismaClient,
  limiteur: Limiteur,
  stockage: Stockage,
) {
  // ── La boutique (RA-1) ──────────────────────────────────────────────────

  app.get(contrat.PATHS.boutique, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const b = await boutique.lire(db, identite.userId);
    if (!b) throw erreurs.introuvable();
    return reply.code(200).send(b);
  });

  app.post(contrat.PATHS.boutique, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const cle = lireCle(req);
    const r = await executerUneSeuleFois(
      db,
      {
        cle,
        methode: 'POST',
        chemin: contrat.PATHS.boutique,
        corps: req.body,
        utilisateurId: identite.userId,
      },
      async () => {
        await exigerDebit(limiteur, `boutique:${identite.userId}`);
        const parse = contrat.ShopOpenSchema.safeParse(req.body);
        if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
        const o = await boutique.ouvrir(db, identite.userId, parse.data.name);
        return { status: o.creee ? 201 : 200, corps: o.boutique };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  // ── Les photos (RA-5, D2) — un corps binaire, dans sa propre portée ─────

  void app.register(async (portee) => {
    portee.addContentTypeParser(
      [...contrat.PHOTO_TYPES],
      { parseAs: 'buffer', bodyLimit: contrat.PHOTO_MAX_BYTES },
      (_req, corps, fait) => fait(null, corps),
    );
    portee.post(contrat.PATHS.photos, async (req, reply) => {
      const identite = exigerIdentite(req.identite);
      const cle = lireCle(req);
      const octets = req.body;
      if (!Buffer.isBuffer(octets) || octets.length === 0) throw contratPhotoInvalide();
      const { id: shopId } = await boutique.exiger(db, identite.userId);
      // L'empreinte des octets, pas les octets : la clé d'idempotence garde
      // une trace de la requête, pas une copie de 10 Mo.
      const empreinte = createHash('sha256').update(octets).digest('hex');
      const r = await executerUneSeuleFois(
        db,
        {
          cle,
          methode: 'POST',
          chemin: contrat.PATHS.photos,
          corps: { empreinte },
          utilisateurId: identite.userId,
        },
        async () => {
          await exigerDebit(limiteur, `photos:${identite.userId}`);
          return { status: 201, corps: await televerser(db, stockage, shopId, octets) };
        },
      );
      return reply.code(r.status).send(r.corps);
    });
  });

  // ── Les articles (RA-2 à RA-7) ──────────────────────────────────────────

  app.get(contrat.PATHS.articles, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    const curseur = (req.query as { curseur?: unknown }).curseur;
    return reply
      .code(200)
      .send(
        await articles.lister(
          db,
          stockage,
          shopId,
          typeof curseur === 'string' ? curseur : undefined,
        ),
      );
  });

  app.post(contrat.PATHS.articles, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const cle = lireCle(req);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    const r = await executerUneSeuleFois(
      db,
      {
        cle,
        methode: 'POST',
        chemin: contrat.PATHS.articles,
        corps: req.body,
        utilisateurId: identite.userId,
      },
      async () => {
        await exigerDebit(limiteur, `articles:${identite.userId}`);
        const parse = contrat.ArticleCreateSchema.safeParse(req.body);
        if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
        const fiche = await articles.creer(db, stockage, shopId, identite.userId, parse.data);
        return { status: 201, corps: fiche };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  app.post(contrat.PATHS.express, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const cle = lireCle(req);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    const r = await executerUneSeuleFois(
      db,
      {
        cle,
        methode: 'POST',
        chemin: contrat.PATHS.express,
        corps: req.body,
        utilisateurId: identite.userId,
      },
      async () => {
        await exigerDebit(limiteur, `articles:${identite.userId}`);
        const parse = contrat.ArticleExpressSchema.safeParse(req.body);
        if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
        const langue = contexte()?.language ?? 'fr';
        const fiche = await articles.creerExpress(
          db,
          stockage,
          shopId,
          identite.userId,
          parse.data,
          langue,
        );
        return { status: 201, corps: fiche };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  app.get(contrat.PATHS.article, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    return reply.code(200).send(await articles.lire(db, stockage, shopId, idDe(req)));
  });

  app.patch(contrat.PATHS.article, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    await exigerDebit(limiteur, `articles:${identite.userId}`);
    const parse = contrat.ArticlePatchSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply
      .code(200)
      .send(await articles.modifier(db, stockage, shopId, idDe(req), parse.data));
  });

  // ── La grille de variantes (F1.2) ───────────────────────────────────────
  // D5 — sans clé d'idempotence : des quantités CIBLES, rejouer ne change rien.

  app.put(contrat.PATHS.grille, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    await exigerDebit(limiteur, `articles:${identite.userId}`);
    const parse = contrat.VariantGridSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply
      .code(200)
      .send(
        await articles.fixerGrille(db, stockage, shopId, identite.userId, idDe(req), parse.data),
      );
  });

  // ── Les états (F1.7) ────────────────────────────────────────────────────
  // D5 — sans clé d'idempotence : l'état CIBLE, rejouer ne change rien.

  app.patch(contrat.PATHS.statut(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    await exigerDebit(limiteur, `articles:${identite.userId}`);
    const parse = contrat.ArticleStatusChangeSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    const r = await articles.changerEtat(db, stockage, shopId, idDe(req), parse.data.status);
    return reply.code(200).send(r.fiche);
  });

  /**
   * D4 — public : la liste ne dit rien de personne et ne change qu'avec un
   * déploiement, d'où un jour de cache. Un univers inconnu rend une liste vide.
   */
  app.get(contratCategorie.PATHS.categories, PUBLIQUE, async (req, reply) => {
    const univers = (req.query as { univers?: unknown }).univers;
    return reply
      .code(200)
      .header('cache-control', 'public, max-age=86400')
      .send({
        categories: contratCategorie.categoriesDe(typeof univers === 'string' ? univers : ''),
      });
  });

  // ── Le stock (F1.6) ─────────────────────────────────────────────────────
  // Sans clé d'idempotence : une quantité CIBLE et le stock attendu (RS-4) —
  // un envoi rejoué trouve sa cible atteinte et n'écrit rien.

  app.get(contratStock.PATHS.stock, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    const q = req.query as { filtre?: unknown; curseur?: unknown };
    const filtre = contratStock.STOCK_FILTERS.find((f) => f === q.filtre) ?? 'all';
    return reply
      .code(200)
      .send(
        await stockBoutique.lister(
          db,
          stockage,
          shopId,
          filtre,
          typeof q.curseur === 'string' ? q.curseur : undefined,
        ),
      );
  });

  app.put(contratStock.PATHS.variante, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    await exigerDebit(limiteur, `stock:${identite.userId}`);
    const parse = contratStock.StockSetSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply
      .code(200)
      .send(
        await stockBoutique.corriger(db, stockage, shopId, identite.userId, idDe(req), parse.data),
      );
  });

  app.put(contratStock.PATHS.seuil, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    await exigerDebit(limiteur, `stock:${identite.userId}`);
    const parse = contratStock.StockThresholdSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply
      .code(200)
      .send(await stockBoutique.fixerSeuil(db, stockage, shopId, idDe(req), parse.data.threshold));
  });

  app.get(contratStock.PATHS.mouvements, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    const curseur = (req.query as { curseur?: unknown }).curseur;
    return reply
      .code(200)
      .send(
        await stockBoutique.mouvements(
          db,
          shopId,
          idDe(req),
          typeof curseur === 'string' ? curseur : undefined,
        ),
      );
  });
}

/** Un corps vide ou d'un autre type que ceux annoncés. */
function contratPhotoInvalide() {
  return erreurs.requeteInvalide({ photo: 'vide' });
}
