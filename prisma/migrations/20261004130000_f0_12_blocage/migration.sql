-- F0.12 — le blocage d'un utilisateur (issue #1088).
-- Spec : docs/specs/F0.12-blocage.md §3, RB-5, D3, D5.
--
-- La table existe depuis F6. Trois choses lui manquaient.

-- RB-5 — on ne se bloque pas soi-même. Une telle ligne ne protégerait de
-- rien et ferait disparaître ses propres contenus des filtres à venir.
ALTER TABLE "user_block" ADD CONSTRAINT "user_block_pas_soi_meme"
  CHECK ("blocker_id" <> "blocked_id");

-- D3 — la date à la MILLISECONDE. Le curseur de la liste l'est (JavaScript
-- n'a pas mieux) ; une colonne à la microseconde ferait sauter, à la page
-- suivante, deux blocages tombés dans la même milliseconde. Le fixer ici plutôt
-- que dans le code : toute écriture future — seed, SQL, `create` — le respecte.
ALTER TABLE "user_block" ALTER COLUMN "created_at" TYPE TIMESTAMPTZ(3);

-- D3 — « mes blocages, du plus récent au plus ancien ». La clé primaire
-- (blocker_id, blocked_id) trouve une paire, pas un ordre de date.
CREATE INDEX "user_block_blocker_id_created_at_idx"
  ON "user_block" ("blocker_id", "created_at" DESC);

-- D5 — un blocage se pose ou se retire, il ne se modifie pas. Sans UPDATE,
-- redater un blocage existant (RB-6 l'interdit) est impossible en base.
REVOKE UPDATE ON "user_block" FROM jp_app;
