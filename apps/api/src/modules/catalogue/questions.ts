/**
 * V2-6 — les questions publiques sur une fiche (F1.20, R-H9, US-VENTE-07)
 *
 * Une acheteuse connectée pose une question sous un article en ligne ; la
 * boutique en est prévenue et répond publiquement ; l'acheteuse est prévenue
 * de la réponse. Le filtre (numéro, invitation à sortir) est dans le schéma
 * du contrat : il refuse avant d'écrire.
 *
 * La fiche montre **les répondues d'abord** (une réponse sert à toutes), puis
 * les plus récentes : le curseur porte donc deux clés, « répondue ou non » et
 * l'identifiant (UUID v7, croissant dans le temps).
 */
import type { question as contrat } from '@jp/contracts';
import { translate, type Language } from '@jp/i18n';
import { Prisma, type PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { depuisCurseur, enPage } from '../../plateforme/pagination.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { estUuid } from '../../plateforme/uuid.js';
import { service as notification } from '../notification/index.js';
import { ERREURS } from './erreurs.js';
import { urlsPhoto } from './photos.js';

const TAILLE_PAGE = 20;

interface LigneQuestion {
  readonly id: string;
  readonly text: string;
  readonly reply_text: string | null;
  readonly replied_at: Date | null;
  readonly created_at: Date;
  readonly author_id: string;
  readonly first_name: string | null;
  readonly r: number;
}

function versQuestion(l: LigneQuestion, lecteurId: string | null): contrat.Question {
  return {
    id: l.id,
    author: l.first_name,
    text: l.text,
    at: l.created_at.toISOString(),
    reply:
      l.reply_text !== null && l.replied_at !== null
        ? { text: l.reply_text, at: l.replied_at.toISOString() }
        : null,
    mine: lecteurId !== null && l.author_id === lecteurId,
  };
}

/** Un article visible sur sa fiche (en ligne ou masqué, RE-5), ou 404. */
async function articleVisible(db: Prisma.TransactionClient | PrismaClient, articleId: string) {
  if (!estUuid(articleId)) throw erreurs.introuvable();
  const a = await db.article.findFirst({
    where: {
      id: articleId,
      deletedAt: null,
      status: { in: ['online', 'hidden'] },
      shop: { deletedAt: null },
    },
    select: {
      id: true,
      name: true,
      status: true,
      shopId: true,
      shop: { select: { userId: true, user: { select: { language: true } } } },
    },
  });
  if (!a) throw erreurs.introuvable();
  return a;
}

const langueDe = (l: string | null | undefined) => (l ?? 'mg') as Language;

/** Ce que la boutique lit d'une question. */
const SELECT_OWN = {
  id: true,
  text: true,
  replyText: true,
  repliedAt: true,
  status: true,
  createdAt: true,
  author: { select: { firstName: true } },
  article: {
    select: {
      id: true,
      name: true,
      photos: { select: { storageKey: true }, orderBy: { position: 'asc' }, take: 1 },
    },
  },
} as const satisfies Prisma.ArticleQuestionSelect;

function versQuestionOwn(
  stockage: Stockage,
  q: Prisma.ArticleQuestionGetPayload<{ select: typeof SELECT_OWN }>,
): contrat.QuestionOwn {
  const photo = q.article.photos[0];
  return {
    id: q.id,
    author: q.author.firstName,
    text: q.text,
    at: q.createdAt.toISOString(),
    reply:
      q.replyText !== null && q.repliedAt !== null
        ? { text: q.replyText, at: q.repliedAt.toISOString() }
        : null,
    hidden: q.status === 'hidden',
    article: {
      id: q.article.id,
      name: q.article.name,
      thumb: photo ? urlsPhoto(stockage, photo.storageKey).thumb : null,
    },
  };
}

export const questions = {
  /** `GET /articles/:id/questions` — public ; `lecteurId` marque les siennes. */
  async lister(
    db: PrismaClient,
    articleId: string,
    lecteurId: string | null,
    curseur: string | undefined,
  ): Promise<contrat.QuestionPage> {
    await articleVisible(db, articleId);
    const c = depuisCurseur(curseur);
    const apres =
      c && (c['r'] === 0 || c['r'] === 1) && typeof c['i'] === 'string' && estUuid(c['i'])
        ? { r: c['r'], i: c['i'] }
        : null;
    // Répondues (r = 0) d'abord, puis du plus récent au plus ancien.
    const lot = await db.$queryRaw<LigneQuestion[]>`
      SELECT q.id, q.text, q.reply_text, q.replied_at, q.created_at, q.author_id,
             u.first_name, (q.reply_text IS NULL)::int AS r
        FROM article_question q JOIN app_user u ON u.id = q.author_id
       WHERE q.article_id = ${articleId}::uuid AND q.status = 'published'
         ${
           apres
             ? Prisma.sql`AND ((q.reply_text IS NULL)::int > ${apres.r}
                  OR ((q.reply_text IS NULL)::int = ${apres.r} AND q.id < ${apres.i}::uuid))`
             : Prisma.empty
         }
       ORDER BY r ASC, q.id DESC
       LIMIT ${TAILLE_PAGE + 1}`;
    const count = await db.articleQuestion.count({
      where: { articleId, status: 'published' },
    });
    const page = enPage(lot, TAILLE_PAGE, (l) => ({ r: l.r, i: l.id }));
    return {
      count,
      elements: page.elements.map((l) => versQuestion(l, lecteurId)),
      curseurSuivant: page.curseurSuivant,
    };
  },

  /**
   * `POST /articles/:id/questions` — sur un article EN LIGNE ; pas sur le
   * sien (409). La boutique est prévenue dans la même transaction.
   */
  async poser(
    db: PrismaClient,
    auteurId: string,
    articleId: string,
    saisie: contrat.QuestionCreate,
  ): Promise<contrat.Question> {
    return db.$transaction(async (tx) => {
      const a = await articleVisible(tx, articleId);
      if (a.status !== 'online') throw erreurs.introuvable();
      if (a.shop.userId === auteurId) throw ERREURS.QUESTION_SOI();
      const q = await tx.articleQuestion.create({
        data: { articleId, authorId: auteurId, text: saisie.text },
        select: { id: true, createdAt: true, author: { select: { firstName: true } } },
      });
      const langue = langueDe(a.shop.user.language);
      await notification.notifier(tx, {
        destinataireId: a.shop.userId,
        type: 'question.nouvelle',
        titre: translate('notification.question_new.title', langue, { article: a.name }),
        corps: translate('notification.question_new.body', langue, { text: saisie.text }),
        donnees: { articleId, questionId: q.id },
      });
      return {
        id: q.id,
        author: q.author.firstName,
        text: saisie.text,
        at: q.createdAt.toISOString(),
        reply: null,
        mine: true,
      };
    });
  },

  /** `GET /boutique/questions` — sur les articles de la boutique, les plus récentes d'abord. */
  async listerBoutique(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    filtre: contrat.QuestionFilter,
    curseur: string | undefined,
  ): Promise<contrat.QuestionOwnPage> {
    const c = depuisCurseur(curseur);
    const apres = c && typeof c['i'] === 'string' && estUuid(c['i']) ? c['i'] : null;
    const sansReponse = { replyText: null, status: 'published' } as const;
    const [lot, unanswered] = await Promise.all([
      db.articleQuestion.findMany({
        where: {
          article: { shopId, deletedAt: null },
          ...(filtre === 'sans_reponse' ? sansReponse : {}),
          ...(apres ? { id: { lt: apres } } : {}),
        },
        orderBy: { id: 'desc' },
        take: TAILLE_PAGE + 1,
        select: SELECT_OWN,
      }),
      db.articleQuestion.count({ where: { article: { shopId, deletedAt: null }, ...sansReponse } }),
    ]);
    const page = enPage(lot, TAILLE_PAGE, (q) => ({ i: q.id }));
    return {
      unanswered,
      elements: page.elements.map((q) => versQuestionOwn(stockage, q)),
      curseurSuivant: page.curseurSuivant,
    };
  },

  /**
   * `PUT /boutique/questions/:id/reponse` — répondre, ou corriger sa réponse.
   * L'acheteuse est prévenue à la PREMIÈRE réponse seulement.
   */
  async repondre(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    questionId: string,
    saisie: contrat.QuestionReply,
    maintenant: Date = new Date(),
  ): Promise<contrat.QuestionOwn> {
    if (!estUuid(questionId)) throw erreurs.introuvable();
    await db.$transaction(async (tx) => {
      const q = await tx.articleQuestion.findFirst({
        where: { id: questionId, article: { shopId } },
        select: {
          replyText: true,
          authorId: true,
          articleId: true,
          author: { select: { language: true } },
          article: { select: { shop: { select: { name: true } } } },
        },
      });
      if (!q) throw erreurs.introuvable();
      await tx.articleQuestion.update({
        where: { id: questionId },
        data: { replyText: saisie.text, repliedAt: maintenant },
      });
      if (q.replyText === null) {
        const langue = langueDe(q.author.language);
        await notification.notifier(tx, {
          destinataireId: q.authorId,
          type: 'question.reponse',
          titre: translate('notification.question_reply.title', langue, {
            shop: q.article.shop.name,
          }),
          corps: translate('notification.question_reply.body', langue, { text: saisie.text }),
          donnees: { articleId: q.articleId, questionId },
        });
      }
    });
    return unePour(db, stockage, shopId, questionId);
  },

  /** `PATCH /boutique/questions/:id` — masquer (ou rétablir) : la fiche ne la montre plus. */
  async moderer(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    questionId: string,
    saisie: contrat.QuestionModeration,
  ): Promise<contrat.QuestionOwn> {
    if (!estUuid(questionId)) throw erreurs.introuvable();
    const n = await db.articleQuestion.updateMany({
      where: { id: questionId, article: { shopId } },
      data: { status: saisie.hidden ? 'hidden' : 'published' },
    });
    if (n.count === 0) throw erreurs.introuvable();
    return unePour(db, stockage, shopId, questionId);
  },
};

/** Une question de la boutique, relue après écriture. */
async function unePour(
  db: PrismaClient,
  stockage: Stockage,
  shopId: string,
  questionId: string,
): Promise<contrat.QuestionOwn> {
  const q = await db.articleQuestion.findFirstOrThrow({
    where: { id: questionId, article: { shopId } },
    select: SELECT_OWN,
  });
  return versQuestionOwn(stockage, q);
}
