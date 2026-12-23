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
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  article as contrat,
  category as contratCategorie,
  HEADERS,
  idempotencyKeySchema,
  paginationSchema,
  storefront as contratVitrine,
  discovery as contratDecouverte,
  stock as contratStock,
  dashboard as contratTableau,
  shipping as contratLivraison,
  follow as contratAbonnement,
  loyalty as contratFidelite,
  question as contratQuestion,
  restock as contratRetour,
  share,
} from '@jp/contracts';
import { translate, type Language } from '@jp/i18n';
import { ariary, formatBare } from '@jp/money';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { PUBLIQUE } from '../../plateforme/acces.js';
import { exigerIdentite } from '../../plateforme/auth.js';
import { contexte } from '../../plateforme/contexte.js';
import type { Limiteur } from '../../plateforme/debit.js';
import { REGLES, reseauIp } from '../../plateforme/debit.js';
import { champsFautifs, erreurs } from '../../plateforme/erreurs.js';
import { executerUneSeuleFois } from '../../plateforme/idempotence.js';
import { service as fidelite } from '../fidelite/index.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { articles } from './articles.js';
import { boutique } from './boutique.js';
import { televerser } from './photos.js';
import { stockBoutique } from './stock.js';
import * as tableauDeBord from './tableau-de-bord.js';
import { decouvrir } from './decouverte.js';
import { questions } from './questions.js';
import { retours } from './retours.js';
import { apercuDe, partages } from './partages.js';
import * as vitrine from './vitrine.js';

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
  { methode: 'POST', chemin: contrat.PATHS.lot, quoi: 'Créer des brouillons en lot (F1.3)' },
  { methode: 'GET', chemin: contratRetour.PATHS.alerte(), quoi: 'Mon alerte de retour (F7.4)' },
  { methode: 'PUT', chemin: contratRetour.PATHS.alerte(), quoi: 'Me prévenir au retour (F7.4)' },
  { methode: 'DELETE', chemin: contratRetour.PATHS.alerte(), quoi: 'Ne plus me prévenir (F7.4)' },
  { methode: 'GET', chemin: contratRetour.PATHS.mesAlertes, quoi: 'Mes alertes de retour (F7.4)' },
  {
    methode: 'GET',
    chemin: contratQuestion.PATHS.questions(),
    quoi: 'Les questions d’un article (F1.20)',
  },
  {
    methode: 'POST',
    chemin: contratQuestion.PATHS.questions(),
    quoi: 'Poser une question (F1.20)',
  },
  {
    methode: 'GET',
    chemin: contratQuestion.PATHS.boutique,
    quoi: 'Les questions à ma boutique (F1.20)',
  },
  {
    methode: 'PUT',
    chemin: contratQuestion.PATHS.reponse(),
    quoi: 'Répondre à une question (F1.20)',
  },
  {
    methode: 'PATCH',
    chemin: contratQuestion.PATHS.moderer(),
    quoi: 'Masquer une question (F1.20)',
  },
  {
    methode: 'GET',
    chemin: contratAbonnement.PATHS.abonnes,
    quoi: 'Les abonnées de ma boutique (F7.15)',
  },
  { methode: 'GET', chemin: contratFidelite.PATHS.clientes, quoi: 'Mes clientes (F7.5)' },
  {
    methode: 'GET',
    chemin: contratFidelite.PATHS.cliente(),
    quoi: 'La fiche d’une cliente (F7.5)',
  },
  {
    methode: 'POST',
    chemin: contratFidelite.PATHS.codes(),
    quoi: 'Envoyer un code à une cliente (F7.9)',
  },
  {
    methode: 'PUT',
    chemin: contratFidelite.PATHS.note(),
    quoi: 'La note privée sur une cliente (F7.5)',
  },
  { methode: 'GET', chemin: contratFidelite.PATHS.paliers, quoi: 'Mes paliers (F7.6)' },
  { methode: 'PUT', chemin: contratFidelite.PATHS.paliers, quoi: 'Régler mes paliers (F7.6)' },
  { methode: 'GET', chemin: contrat.PATHS.article, quoi: 'Un de mes articles (F1.1)' },
  { methode: 'PATCH', chemin: contrat.PATHS.article, quoi: 'Modifier un de mes articles (F1.1)' },
  {
    methode: 'POST',
    chemin: contrat.PATHS.dupliquer(),
    quoi: 'Dupliquer un article en brouillon (F1.8)',
  },
  {
    methode: 'PUT',
    chemin: contrat.PATHS.promotion(),
    quoi: 'Lancer ou changer la promotion d’un article (F1.9)',
  },
  {
    methode: 'DELETE',
    chemin: contrat.PATHS.promotion(),
    quoi: 'Arrêter la promotion d’un article (F1.9)',
  },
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
    methode: 'PATCH',
    chemin: contratVitrine.PATHS.description,
    quoi: 'Présentation « À propos » (F1.11)',
  },
  {
    methode: 'PUT',
    chemin: contratLivraison.PATHS.delaiDeclare,
    quoi: 'Délai d’expédition annoncé par la boutique (F5.9)',
  },
  { methode: 'GET', chemin: '/boutiques/:ref/vitrine', quoi: 'Vitrine publique (F1.11)' },
  { methode: 'GET', chemin: '/boutiques/:ref/articles', quoi: 'Grille publique (F1.11)' },
  { methode: 'GET', chemin: '/boutiques/:ref/avis', quoi: 'Avis publics (F1.11)' },
  { methode: 'GET', chemin: '/boutiques/:ref/directs', quoi: 'Directs publics (F1.11)' },
  { methode: 'GET', chemin: '/articles/:id', quoi: 'Fiche publique (F1.11)' },
  {
    methode: 'GET',
    chemin: '/decouverte',
    quoi: 'La découverte : boutiques vérifiées, catégories, nouveautés (F8.1, F8.7)',
  },
  {
    methode: 'GET',
    chemin: '/boutique/tableau-de-bord',
    quoi: 'Chiffre par origine, 30 jours (F1.19)',
  },
  { methode: 'GET', chemin: '/b/:ref', quoi: 'Aperçu de lien d’une vitrine, HTML (F1.19)' },
  { methode: 'GET', chemin: '/a/:id', quoi: 'Aperçu de lien d’une fiche, HTML (F1.19)' },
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

/**
 * F1.11 (D7) — une vitrine partagée est ouverte par cent personnes à la
 * fois : trente secondes de cache suffisent à absorber la vague, et l'épuisé
 * comme le prix suivent vite.
 */
export const CACHE_VITRINE = 'public, max-age=30';

/** F1.19 (D4) — un aperçu de lien change peu ; les robots le relisent souvent. */
export const CACHE_APERCU = 'public, max-age=300';

const formaterAriary = (n: number) => formatBare(ariary(n));

/** Revue F1.19 — les robots d'aperçu : 600 par minute et par réseau. */
export const PLAFOND_APERCU = { max: 600, fenetreMs: 60_000 } as const;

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
  /** V2-8 (F7.11) — l'adresse publique des liens courts (`JP_URL_PARTAGE`). */
  basePartage: string = share.BASE_PUBLIQUE,
) {
  const liens = partages(basePartage);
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

  // ── V2-2 — le lot, la copie (F1.3, F1.8) ────────────────────────────────
  // Deux créations : sous clé d'idempotence, un envoi rejoué après une
  // coupure rend le même lot, la même copie — jamais un doublon.

  app.post(contrat.PATHS.lot, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const cle = lireCle(req);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    const r = await executerUneSeuleFois(
      db,
      {
        cle,
        methode: 'POST',
        chemin: contrat.PATHS.lot,
        corps: req.body,
        utilisateurId: identite.userId,
      },
      async () => {
        await exigerDebit(limiteur, `articles:${identite.userId}`);
        const parse = contrat.ArticleBatchSchema.safeParse(req.body);
        if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
        const langue = contexte()?.language ?? 'fr';
        const lot = await articles.creerLot(
          db,
          stockage,
          shopId,
          identite.userId,
          parse.data,
          langue,
        );
        return { status: 201, corps: lot };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  app.post(contrat.PATHS.dupliquer(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const cle = lireCle(req);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    const r = await executerUneSeuleFois(
      db,
      {
        cle,
        methode: 'POST',
        chemin: contrat.PATHS.dupliquer(idDe(req)),
        corps: req.body ?? null,
        utilisateurId: identite.userId,
      },
      async () => {
        await exigerDebit(limiteur, `articles:${identite.userId}`);
        const copie = await articles.dupliquer(db, stockage, shopId, identite.userId, idDe(req));
        return { status: 201, corps: copie };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  // ── V2-2 — la promotion (F1.9) ──────────────────────────────────────────
  // Sans clé d'idempotence : un état CIBLE (prix et fin), rejouer ne change rien.

  app.put(contrat.PATHS.promotion(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    await exigerDebit(limiteur, `articles:${identite.userId}`);
    const parse = contrat.ArticlePromoSetSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    const fiche = await articles.lancerPromo(db, stockage, shopId, idDe(req), parse.data);
    // V2-3 (F7.23, R-Q6) — les abonnées qui gardent les promotions de la
    // boutique ; au plus une fois par 24 h. Un échec ici ne défait pas la promotion.
    await fidelite.abonnes
      .prevenir(db, shopId, { type: 'promo', articleId: fiche.id })
      .catch((e: unknown) => req.log.warn({ err: e }, 'abonnées non prévenues (promotion)'));
    return reply.code(200).send(fiche);
  });

  app.delete(contrat.PATHS.promotion(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    await exigerDebit(limiteur, `articles:${identite.userId}`);
    return reply.code(200).send(await articles.arreterPromo(db, stockage, shopId, idDe(req)));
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
    // V2-3 (F7.23) — la PREMIÈRE mise en ligne est une nouveauté pour les abonnées.
    if (r.premiere) {
      await fidelite.abonnes
        .prevenir(db, shopId, { type: 'nouveaute', articleId: r.fiche.id })
        .catch((e: unknown) => req.log.warn({ err: e }, 'abonnées non prévenues (nouveauté)'));
    }
    return reply.code(200).send(r.fiche);
  });

  // ── V2-7 — « Prévenez-moi quand ça revient » (F7.4) ────────────────────
  // Des états cibles : rejouer ne change rien, aucune clé d'idempotence.

  app.get(contratRetour.PATHS.alerte(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await retours.etat(db, identite.userId, idDe(req)));
  });

  app.put(contratRetour.PATHS.alerte(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    await exigerDebit(limiteur, `alertes:${identite.userId}`);
    return reply.code(200).send(await retours.demander(db, identite.userId, idDe(req)));
  });

  app.delete(contratRetour.PATHS.alerte(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await retours.annuler(db, identite.userId, idDe(req)));
  });

  app.get(contratRetour.PATHS.mesAlertes, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    return reply.code(200).send(await retours.lister(db, stockage, identite.userId));
  });

  // ── V2-6 — les questions publiques (F1.20) ─────────────────────────────
  // Lire : public (la lectrice connectée voit lesquelles sont les siennes).
  // Poser : un compte, débit limité. Répondre, masquer : des états cibles.

  app.get(contratQuestion.PATHS.questions(), PUBLIQUE, async (req, reply) => {
    const parse = paginationSchema.safeParse(req.query);
    const curseur = parse.success ? (parse.data.curseur ?? undefined) : undefined;
    return reply
      .code(200)
      .header('cache-control', 'private, no-store')
      .send(await questions.lister(db, idDe(req), req.identite?.userId ?? null, curseur));
  });

  app.post(contratQuestion.PATHS.questions(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    await exigerDebit(limiteur, `questions:${identite.userId}`);
    const parse = contratQuestion.QuestionCreateSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply.code(201).send(await questions.poser(db, identite.userId, idDe(req), parse.data));
  });

  app.get(contratQuestion.PATHS.boutique, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    const q = req.query as { filtre?: unknown; curseur?: unknown };
    const filtre: contratQuestion.QuestionFilter =
      q.filtre === 'toutes' ? 'toutes' : 'sans_reponse';
    const curseur = typeof q.curseur === 'string' ? q.curseur : undefined;
    return reply
      .code(200)
      .send(await questions.listerBoutique(db, stockage, shopId, filtre, curseur));
  });

  app.put(contratQuestion.PATHS.reponse(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    await exigerDebit(limiteur, `questions:${identite.userId}`);
    const parse = contratQuestion.QuestionReplySchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply
      .code(200)
      .send(await questions.repondre(db, stockage, shopId, idDe(req), parse.data));
  });

  app.patch(contratQuestion.PATHS.moderer(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    const parse = contratQuestion.QuestionModerationSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply
      .code(200)
      .send(await questions.moderer(db, stockage, shopId, idDe(req), parse.data));
  });

  // ── V2-11 — mes clientes et mes paliers (F7.5, F7.6, F7.18) ─────────────
  // Les écritures sont des états cibles (la note, les paliers) : rejouer ne
  // change rien, d'où aucune clé d'idempotence.

  app.get(contratFidelite.PATHS.clientes, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    const parse = contratFidelite.CustomerListQuerySchema.safeParse(req.query);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply
      .code(200)
      .header('cache-control', 'private, no-store')
      .send(await fidelite.rang.lister(db, shopId, parse.data));
  });

  app.get(contratFidelite.PATHS.cliente(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    return reply
      .code(200)
      .header('cache-control', 'private, no-store')
      .send(await fidelite.rang.fiche(db, shopId, idDe(req)));
  });

  app.put(contratFidelite.PATHS.note(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    await exigerDebit(limiteur, `clientes:${identite.userId}`);
    const parse = contratFidelite.CustomerNoteSetSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply.code(200).send(await fidelite.rang.fixerNote(db, shopId, idDe(req), parse.data));
  });

  // V2-12 (F7.9) — un code personnel : un geste, protégé par une clé
  // d'idempotence (deux appuis n'envoient pas deux codes).
  app.post(contratFidelite.PATHS.codes(), async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const cle = lireCle(req);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    const r = await executerUneSeuleFois(
      db,
      {
        cle,
        methode: 'POST',
        chemin: contratFidelite.PATHS.codes(idDe(req)),
        corps: req.body ?? null,
        utilisateurId: identite.userId,
      },
      async () => {
        await exigerDebit(limiteur, `codes:${identite.userId}`);
        const parse = contratFidelite.CodeSendSchema.safeParse(req.body);
        if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
        return {
          status: 201,
          corps: await fidelite.offres.envoyerCode(db, shopId, idDe(req), parse.data),
        };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  app.get(contratFidelite.PATHS.paliers, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    return reply.code(200).send(await fidelite.rang.lirePaliers(db, shopId));
  });

  app.put(contratFidelite.PATHS.paliers, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    await exigerDebit(limiteur, `paliers:${identite.userId}`);
    const parse = contratFidelite.TiersSetSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return reply.code(200).send(await fidelite.rang.fixerPaliers(db, shopId, parse.data));
  });

  // ── V2-3 — les abonnées de la boutique (F7.15, R-Q3) ───────────────────

  app.get(contratAbonnement.PATHS.abonnes, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const { id: shopId } = await boutique.exiger(db, identite.userId);
    const parse = paginationSchema.safeParse(req.query);
    const curseur = parse.success ? (parse.data.curseur ?? undefined) : undefined;
    return reply.code(200).send(await fidelite.abonnes.lister(db, shopId, curseur));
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

  // ── Vitrine publique (F1.11) ───────────────────────────────────────────

  /**
   * RV-1 — sans compte. Débit par adresse IP : une lecture publique n'a
   * pas d'autre porteur. La réponse ne dépend ni du jeton ni de la session
   * (rien de personnel) : elle peut aller dans un cache partagé.
   */
  const debitPublic = async (req: FastifyRequest) => {
    // Revue — le réseau (/64 en IPv6), pas l'adresse : un abonné en tire
    // des milliards. Même règle que l'identité.
    const verdict = await limiteur.verifier(
      `vitrine:${reseauIp(req.ip || 'inconnue')}`,
      REGLES.lecture,
    );
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
  };
  const lirePublic = async (req: FastifyRequest) => {
    await debitPublic(req);
    const parse = paginationSchema.safeParse(req.query);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return parse.data;
  };
  const ref = (req: FastifyRequest) => (req.params as { ref: string }).ref;
  /**
   * Revue — l'en-tête de cache posé APRÈS la lecture : écrit avant (dans la
   * chaîne `reply.header(...).send(await …)`, évaluée avant l'argument), il
   * restait sur une 404 ou une 500, et un cache partagé resservait la panne.
   */
  const publique = (reply: FastifyReply, corps: unknown) =>
    reply.code(200).header('cache-control', CACHE_VITRINE).send(corps);

  app.get('/boutiques/:ref/vitrine', PUBLIQUE, async (req, reply) => {
    const { taille } = await lirePublic(req);
    return publique(reply, await vitrine.lire(db, stockage, ref(req), taille));
  });

  app.get('/boutiques/:ref/articles', PUBLIQUE, async (req, reply) => {
    const { curseur, taille } = await lirePublic(req);
    return publique(reply, await vitrine.articles(db, stockage, ref(req), curseur, taille));
  });

  app.get('/boutiques/:ref/avis', PUBLIQUE, async (req, reply) => {
    const { curseur, taille } = await lirePublic(req);
    return publique(reply, await vitrine.avis(db, ref(req), curseur, taille));
  });

  app.get('/boutiques/:ref/directs', PUBLIQUE, async (req, reply) => {
    const { curseur, taille } = await lirePublic(req);
    return publique(reply, await vitrine.directs(db, ref(req), curseur, taille));
  });

  app.get('/articles/:id', PUBLIQUE, async (req, reply) => {
    await lirePublic(req);
    const { id } = req.params as { id: string };
    const viewer = req.identite?.userId ?? null;
    const f = await vitrine.fiche(db, stockage, id, viewer);
    // V2-12 (F7.24) — connectée, la fiche porte SON prix de palier : jamais en cache partagé.
    if (viewer) return reply.code(200).header('cache-control', 'private, no-store').send(f);
    return publique(reply, f);
  });

  // Lot B — la découverte : publique, même débit et même cache que la vitrine.
  app.get(contratDecouverte.PATHS.decouverte, PUBLIQUE, async (req, reply) => {
    await debitPublic(req);
    const parse = contratDecouverte.DiscoveryQuerySchema.safeParse(req.query);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    return publique(reply, await decouvrir(db, stockage, parse.data));
  });

  /** D3 — « À propos », par la propriétaire ; rend sa boutique. */
  app.patch(contratVitrine.PATHS.description, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const cle = lireCle(req);
    await boutique.exiger(db, identite.userId);
    const r = await executerUneSeuleFois(
      db,
      {
        cle,
        methode: 'PATCH',
        chemin: contratVitrine.PATHS.description,
        corps: req.body,
        utilisateurId: identite.userId,
      },
      async () => {
        await exigerDebit(limiteur, `boutique:${identite.userId}`);
        const parse = contratVitrine.ShopDescriptionSchema.safeParse(req.body);
        if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
        await vitrine.fixerDescription(db, identite.userId, parse.data);
        return { status: 200, corps: await boutique.lire(db, identite.userId) };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  /** F5.9 (RD-2) — le délai d'expédition annoncé par la boutique ; rend sa boutique. */
  app.put(contratLivraison.PATHS.delaiDeclare, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const cle = lireCle(req);
    await boutique.exiger(db, identite.userId);
    const r = await executerUneSeuleFois(
      db,
      {
        cle,
        methode: 'PUT',
        chemin: contratLivraison.PATHS.delaiDeclare,
        corps: req.body,
        utilisateurId: identite.userId,
      },
      async () => {
        await exigerDebit(limiteur, `boutique:${identite.userId}`);
        const parse = contratLivraison.DeclaredShippingDelaySchema.safeParse(req.body);
        if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
        return {
          status: 200,
          corps: await boutique.fixerDelaiDeclare(db, identite.userId, parse.data),
        };
      },
    );
    return reply.code(r.status).send(r.corps);
  });

  // ── Tableau de bord et aperçu de lien (F1.19) ─────────────────────────

  /**
   * Revue F1.19 — les robots d'aperçu (WhatsApp, Meta) sortent de peu
   * d'adresses : un lien très partagé ne doit pas perdre sa carte sur un 429.
   * Plafond propre, plus large que la lecture publique.
   */
  const lireApercu = async (req: FastifyRequest) => {
    const verdict = await limiteur.verifier(
      `apercu:${reseauIp(req.ip || 'inconnue')}`,
      PLAFOND_APERCU,
    );
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
  };
  /**
   * Le cache après la lecture réussie (F1.11) ; une politique de contenu
   * stricte en défense de plus — aucun script ne doit s'y exécuter.
   */
  const envoyerApercu = (reply: FastifyReply, html: string) =>
    reply
      .code(200)
      .header('cache-control', CACHE_APERCU)
      .header(
        'content-security-policy',
        "default-src 'none'; img-src https:; style-src 'unsafe-inline'",
      )
      .type('text/html; charset=utf-8')
      .send(html);

  /** RC-4, D3 — le chiffre des 30 derniers jours par origine. */
  app.get(contratTableau.PATHS.tableauDeBord, async (req, reply) => {
    const identite = exigerIdentite(req.identite);
    const b = await boutique.exiger(db, identite.userId);
    return reply.code(200).send(await tableauDeBord.lire(db, b.id));
  });

  /**
   * RC-5, D4 — l'aperçu d'une vitrine : les mêmes règles de visibilité que
   * `GET /boutiques/:ref/vitrine` (même lecture), rendu en HTML échappé.
   */
  app.get('/b/:ref', PUBLIQUE, async (req, reply) => {
    await lireApercu(req);
    const langue = req.contexte?.language ?? 'fr';
    const v = await vitrine.lire(db, stockage, ref(req), 1);
    const b = v.header.boutique;
    const html = share.pageApercu({
      titre: b.nom,
      description: share.resume(v.header.description, translate('preview.shop_fallback', langue)),
      url: share.lienVitrine(b.slug),
      image: b.logoUrl ?? v.articles.elements[0]?.cover?.list ?? null,
      type: 'website',
      langue,
      lienApplication: `jp://b/${encodeURIComponent(b.slug)}`,
      libelleOuvrir: translate('preview.open', langue),
    });
    return envoyerApercu(reply, html);
  });

  // ── V2-8 — le partage (F7.11) ───────────────────────────────────────────

  /** Une page d'état : le lien circule encore, la page doit rester utile (jamais une erreur brute). */
  const pageEtat = (reply: FastifyReply, statut: number, titre: string, langue: Language) =>
    reply
      .code(statut)
      .header('cache-control', 'public, max-age=60')
      .header('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'")
      .type('text/html; charset=utf-8')
      .send(
        share.pageApercu({
          titre,
          description: translate('preview.gone_body', langue),
          url: share.BASE_PUBLIQUE,
          image: null,
          type: 'website',
          langue,
          lienApplication: 'jp://accueil',
          libelleOuvrir: translate('preview.open', langue),
        }),
      );

  /** `POST /partages` — sans compte possible ; le partage d'une personne connectée lui est rattaché. */
  app.post(share.PATHS.partages, PUBLIQUE, async (req, reply) => {
    const verdict = await limiteur.verifier(
      `partage:${reseauIp(req.ip || 'inconnue')}`,
      REGLES.ecriture,
    );
    if (!verdict.autorise) throw erreurs.debitDepasse(`${verdict.attendreS}s`);
    const parse = share.ShareCreateSchema.safeParse(req.body);
    if (!parse.success) throw erreurs.requeteInvalide(champsFautifs(parse.error.issues));
    const langue = req.contexte?.language ?? 'fr';
    return reply
      .code(201)
      .send(await liens.creer(db, stockage, req.identite?.userId ?? null, parse.data, langue));
  });

  /** `GET /p/:code` — l'aperçu de la cible (balises Open Graph), et l'ouverture comptée. */
  app.get(share.PATHS.court(), PUBLIQUE, async (req, reply) => {
    await lireApercu(req);
    const langue = req.contexte?.language ?? 'fr';
    const { code } = req.params as { code: string };
    const agent = req.headers['user-agent'];
    const r = await liens.ouvrir(db, stockage, code, agent, langue);
    if (r === null) return pageEtat(reply, 404, translate('preview.unknown_title', langue), langue);
    if ('disparue' in r)
      return pageEtat(reply, 410, translate('preview.gone_title', langue), langue);
    const a = r.apercu;
    return envoyerApercu(
      reply,
      share.pageApercu({
        titre: a.titre,
        description: a.description,
        url: a.url,
        image: a.image,
        type: a.type,
        langue,
        lienApplication: a.lienApplication,
        libelleOuvrir: translate('preview.open', langue),
      }),
    );
  });

  /** `GET /d/:id` — l'aperçu d'un direct, comme `/a` et `/b`. */
  app.get(share.PATHS.apercuDirect, PUBLIQUE, async (req, reply) => {
    await lireApercu(req);
    const langue = req.contexte?.language ?? 'fr';
    const a = await apercuDe(db, stockage, 'direct', (req.params as { id: string }).id, langue);
    return envoyerApercu(
      reply,
      share.pageApercu({
        titre: a.titre,
        description: a.description,
        url: a.url,
        image: a.image,
        type: a.type,
        langue,
        lienApplication: a.lienApplication,
        libelleOuvrir: translate('preview.open', langue),
      }),
    );
  });

  /** RC-5 — l'aperçu d'une fiche : en ligne ou masquée (RE-5), comme la fiche publique. */
  app.get('/a/:id', PUBLIQUE, async (req, reply) => {
    await lireApercu(req);
    const langue = req.contexte?.language ?? 'fr';
    const { id } = req.params as { id: string };
    const f = await vitrine.fiche(db, stockage, id);
    const html = share.pageApercu({
      titre: `${f.name} — ${formaterAriary(f.priceAriary)} Ar`,
      description: share.resume(f.description, f.boutique.nom),
      url: share.lienArticle(f.id),
      image: f.photos[0]?.urls.list ?? null,
      type: 'product',
      langue,
      lienApplication: `jp://article/${encodeURIComponent(f.id)}`,
      libelleOuvrir: translate('preview.open', langue),
    });
    return envoyerApercu(reply, html);
  });
}

/** Un corps vide ou d'un autre type que ceux annoncés. */
function contratPhotoInvalide() {
  return erreurs.requeteInvalide({ photo: 'vide' });
}
