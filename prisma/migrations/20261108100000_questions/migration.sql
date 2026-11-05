-- V2-6 — les questions publiques sur une fiche (F1.20).

-- La réponse est datée : la boutique voit depuis quand elle a répondu, et
-- la fiche range les réponses récentes en premier.
ALTER TABLE "article_question" ADD COLUMN "replied_at" TIMESTAMPTZ(6);
UPDATE "article_question" SET "replied_at" = "created_at" WHERE "reply_text" IS NOT NULL;

ALTER TABLE "article_question" ADD CONSTRAINT "article_question_reponse_datee"
  CHECK (("reply_text" IS NULL) = ("replied_at" IS NULL));
ALTER TABLE "article_question" ADD CONSTRAINT "article_question_texte_court"
  CHECK (char_length("text") BETWEEN 1 AND 300);
ALTER TABLE "article_question" ADD CONSTRAINT "article_question_reponse_courte"
  CHECK ("reply_text" IS NULL OR char_length("reply_text") BETWEEN 1 AND 500);

-- « À répondre » : les questions publiées encore sans réponse, d'un coup d'œil.
CREATE INDEX "article_question_sans_reponse" ON "article_question" ("article_id", "created_at")
  WHERE "reply_text" IS NULL AND "status" = 'published';
