/**
 * Contrat — les questions publiques sur une fiche (V2-6 : F1.20, R-H9,
 * US-VENTE-07)
 *
 * Une question est publique, la réponse de la boutique aussi : écrite une
 * fois, elle sert à toutes les acheteuses suivantes, et la messagerie libre
 * (F7.14) reste fermée. D'où le **blocage explicite** de ce qui ferait sortir
 * de la plateforme (CA5) : un numéro de téléphone, une invitation sur une
 * autre messagerie. Refus nommé, jamais silencieux.
 */
import { z } from 'zod';
import { pageSchema } from './common.js';
import { contientCoordonnees } from './live.js';

export const DOMAINE = 'question' as const;

export const QUESTION_MAX = 300;
export const REPONSE_MAX = 500;
/** La fiche montre d'abord tant de questions ; « Voir les n questions » déplie. */
export const QUESTIONS_VISIBLES = 3;

/** CA5 — une invitation à poursuivre ailleurs (WhatsApp, Messenger…). */
export function inviteASortir(texte: string): boolean {
  return /\b(whats?app|wat?sap+|messenger|facebook|fb|insta(gram)?|telegram|viber|inbox|imo)\b/i.test(
    texte,
  );
}

/** Le motif d'un refus, nommé dans `champs.text` : l'écran sait quoi dire. */
export function problemeTexte(texte: string): 'coordonnees' | 'sortie' | null {
  if (contientCoordonnees(texte)) return 'coordonnees';
  if (inviteASortir(texte)) return 'sortie';
  return null;
}

const texte = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .superRefine((t, ctx) => {
      const p = problemeTexte(t);
      if (p) ctx.addIssue({ code: 'custom', message: p });
    });

/** `POST /articles/:id/questions` — une acheteuse connectée. */
export const QuestionCreateSchema = z.object({ text: texte(QUESTION_MAX) }).strict();
export type QuestionCreate = z.infer<typeof QuestionCreateSchema>;

/** `PUT /boutique/questions/:id/reponse` — la réponse (la remplacer est permis). */
export const QuestionReplySchema = z.object({ text: texte(REPONSE_MAX) }).strict();
export type QuestionReply = z.infer<typeof QuestionReplySchema>;

/** `PATCH /boutique/questions/:id` — masquer (ou rétablir) une question. */
export const QuestionModerationSchema = z.object({ hidden: z.boolean() }).strict();
export type QuestionModeration = z.infer<typeof QuestionModerationSchema>;

const instant = z.iso.datetime({ offset: true });

/** Une question vue sur la fiche : un prénom, jamais une adresse ni un numéro. */
export const QuestionSchema = z.object({
  id: z.uuid(),
  author: z.string().nullable(),
  text: z.string(),
  at: instant,
  reply: z.object({ text: z.string(), at: instant }).nullable(),
  /** La question est de la lectrice (connectée). */
  mine: z.boolean(),
});
export type Question = z.infer<typeof QuestionSchema>;

/** `GET /articles/:id/questions` — les publiées, les répondues d'abord. */
export const QuestionPageSchema = pageSchema(QuestionSchema).extend({
  count: z.number().int().min(0),
});
export type QuestionPage = z.infer<typeof QuestionPageSchema>;

export const QUESTION_FILTERS = ['sans_reponse', 'toutes'] as const;
export type QuestionFilter = (typeof QUESTION_FILTERS)[number];

/** Une question vue par la boutique : l'article concerné, et masquée ou non. */
export const QuestionOwnSchema = QuestionSchema.omit({ mine: true }).extend({
  article: z.object({ id: z.uuid(), name: z.string(), thumb: z.string().nullable() }),
  hidden: z.boolean(),
});
export type QuestionOwn = z.infer<typeof QuestionOwnSchema>;

export const QuestionOwnPageSchema = pageSchema(QuestionOwnSchema).extend({
  /** Les questions publiées encore sans réponse : le chiffre de l'entrée. */
  unanswered: z.number().int().min(0),
});
export type QuestionOwnPage = z.infer<typeof QuestionOwnPageSchema>;

const id = (x: string, motif: string) => (x === motif ? x : encodeURIComponent(x));

export const PATHS = {
  questions: (articleId: string = ':id') => `/articles/${id(articleId, ':id')}/questions`,
  boutique: '/boutique/questions',
  reponse: (x: string = ':id') => `/boutique/questions/${id(x, ':id')}/reponse`,
  moderer: (x: string = ':id') => `/boutique/questions/${id(x, ':id')}`,
} as const;
