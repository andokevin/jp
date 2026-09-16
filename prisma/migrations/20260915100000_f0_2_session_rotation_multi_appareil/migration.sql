-- ═══════════════════════════════════════════════════════════════════════════
-- F0.2 — M1, expansion : rotation du jeton de rafraîchissement, multi-appareil
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Motif EXPANSION / CONTRACTION. M1 ajoute et renomme, elle ne supprime rien.
-- `famille` reste : avec une ligne par appareil elle vaudrait toujours `id`,
-- mais la retirer maintenant ferait tomber l'API en place pendant la bascule.
-- C'est M2 qui la retirera, après la livraison backend.
--
-- Ce que la table `session` devient : UNE LIGNE PAR APPAREIL, et non une par
-- rotation. Le secret est stable pour la vie de la session ; seule la
-- génération tourne. `hash(secret)` authentifie pour toujours, la génération se
-- compare APRÈS authentification — c'est ce qui rend la détection de rejeu
-- exacte sans conserver le moindre historique.

BEGIN;

-- ── session : le secret stable remplace l'empreinte du jeton ─────────────────
--
-- Renommage et non ajout : la colonne ne portait pas la même chose, mais elle
-- porte toujours une empreinte SHA-256 unique. Un ADD + DROP perdrait l'index
-- unique et les lignes en même temps.

ALTER TABLE "session" RENAME COLUMN "token_hash" TO "refresh_secret_hash";
-- Le nom de l'index est resté FRANÇAIS : l'étape d'anglicisation
-- (20260908130000) a renommé les colonnes de `session` et pas ses index.
-- On le remet d'aplomb au passage, sur la convention Prisma
-- `<table>_<colonne>_key`.
ALTER INDEX "session_jeton_empreinte_key" RENAME TO "session_refresh_secret_hash_key";

-- ── session : les six colonnes de F0.2 ──────────────────────────────────────
--
-- `absolute_expires_at` arrive NOT NULL avec un DEFAULT TEMPORAIRE : sans lui,
-- l'ALTER échouerait sur les lignes existantes. Le défaut est retiré juste
-- après — le calcul appartient au code, pas à la base, et un défaut oublié ici
-- masquerait pour toujours un oubli d'écriture dans `ouvrirSession`.

ALTER TABLE "session"
  ADD COLUMN "generation"          INTEGER      NOT NULL DEFAULT 1,
  ADD COLUMN "grace_until"         TIMESTAMPTZ(6),
  ADD COLUMN "absolute_expires_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "last_used_at"        TIMESTAMPTZ(6),
  ADD COLUMN "revoked_reason"      TEXT,
  ADD COLUMN "reverified_at"       TIMESTAMPTZ(6);

ALTER TABLE "session" ALTER COLUMN "absolute_expires_at" DROP DEFAULT;

-- ── Le backfill, et pourquoi cette valeur-là ────────────────────────────────
--
-- `refresh_secret_hash` est NOT NULL et on ne peut pas fabriquer un secret pour
-- une ligne existante : on n'a que l'empreinte d'un jeton d'accès long.
--
-- 'legacy:' || id ne peut PAR CONSTRUCTION jamais être une empreinte SHA-256
-- hexadécimale de 64 caractères. Donc jamais collisionnable, donc jamais
-- rafraîchissable. Ce n'est pas une précaution : c'est ce qui rend la ligne
-- inerte plutôt que devinable.

UPDATE "session"
   SET "refresh_secret_hash" = 'legacy:' || "id"::text
 WHERE length("refresh_secret_hash") <> 64;

-- ── Les sessions F0.1 sont toutes révoquées (décision D8) ───────────────────
--
-- Aucun client n'est déployé : `ClientApi` n'est instancié nulle part et la
-- base de développement est recréée. Les laisser vivantes ferait circuler des
-- jetons que le nouveau `verifierJeton` ne sait plus lire — une panne
-- silencieuse à la place d'une reconnexion franche.

UPDATE "session"
   SET "revoked_at"     = CURRENT_TIMESTAMP,
       "revoked_reason" = 'migration'
 WHERE "revoked_at" IS NULL;

-- ── access_token : le laissez-passer court, dans sa propre table ────────────
--
-- PAS de colonne `revoked_at`. La validité se lit PAR JOINTURE sur la session :
-- révoquer une session invalide tous ses jetons d'accès sans écriture
-- supplémentaire et sans délai. C'est ce qui rend tenable un jeton opaque
-- vérifié en base, et ce qui permet de couper un appareil MAINTENANT.
--
-- Une table séparée plutôt qu'une colonne écrasée à chaque rotation : deux
-- rotations concurrentes produisent alors deux jetons d'accès TOUS DEUX
-- valides, au lieu d'un survivant et d'un appelant reparti avec un jeton déjà
-- mort. Un jeton vit 15 minutes, soit environ quatre lignes vivantes par
-- appareil — la crainte du volume ne tient pas.

CREATE TABLE "access_token" (
    "id"         UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "access_token_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "access_token_token_hash_key" ON "access_token"("token_hash");
CREATE INDEX "access_token_session_id_idx" ON "access_token"("session_id");
CREATE INDEX "access_token_expires_at_idx" ON "access_token"("expires_at");

ALTER TABLE "access_token" ADD CONSTRAINT "access_token_session_id_fkey"
  FOREIGN KEY ("session_id") REFERENCES "session"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- ── LE PIÈGE : access_token doit porter son propre REVOKE ───────────────────
--
-- La migration `socle` pose ALTER DEFAULT PRIVILEGES, qui accorde
-- automatiquement SELECT, INSERT, UPDATE, DELETE à jp_app sur TOUTE TABLE
-- FUTURE — le fichier le documente lui-même comme « le piège de ce
-- dispositif ». Sans les deux lignes ci-dessous, jp_app pourrait modifier un
-- jeton d'accès.
--
-- Un jeton d'accès ne se modifie JAMAIS : il naît, il expire, il est supprimé.
-- DELETE reste nécessaire pour la purge opportuniste faite à chaque rotation.

REVOKE UPDATE ON "access_token" FROM jp_app;

COMMENT ON TABLE "access_token" IS
  'Jeton d''acces court (15 min). Ne JAMAIS accorder UPDATE a jp_app : un jeton ne se modifie pas. '
  'Pas de colonne revoked_at : la validite se lit par jointure sur session, ce qui rend la revocation immediate et sans ecriture.';

COMMENT ON TABLE "session" IS
  'Une ligne par APPAREIL, pas par rotation (F0.2). Le secret de rafraichissement est stable, seule generation tourne. '
  'Le secret n''est jamais stocke en clair, seulement son empreinte SHA-256. La colonne famille est morte, M2 la retirera.';

COMMIT;
