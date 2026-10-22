-- F3.5 — frais de livraison par zone (issue #154).
-- Spec : docs/specs/F3.5-frais-par-zone.md §2 RZ-1, RZ-3, §3 D1, D2.
--
-- Les tables existent (schéma complet) et sont vides. Les zones sont des
-- données de référence de `@jp/contracts/shipping` : cette migration les
-- sème une première fois (revue — une base passée par `migrate deploy` seul
-- n'aurait eu aucune zone, et le calcul des frais aurait échoué) ; le seed
-- les tient ensuite à jour. L'application ne fait que les lire.

ALTER TABLE "delivery_zone"
  ADD COLUMN "position"    integer NOT NULL DEFAULT 0,
  ADD COLUMN "is_fallback" boolean NOT NULL DEFAULT false;

-- D2 — une liste de quartiers est un tableau (de chaînes normalisées : le
-- seed les écrit par `normaliserQuartier`). La recherche `@>` n'aurait aucun
-- sens sur un objet ou un nombre.
ALTER TABLE "delivery_zone" ADD CONSTRAINT "delivery_zone_quartiers_tableau"
  CHECK (jsonb_typeof("neighborhoods") = 'array'
         AND NOT jsonb_path_exists("neighborhoods", 'strict $[*] ? (@.type() != "string")'));
ALTER TABLE "delivery_zone" ADD CONSTRAINT "delivery_zone_delai"
  CHECK ("transit_days" BETWEEN 0 AND 30);

-- RZ-1 — un seul repli : sinon « le » quartier inconnu aurait deux zones.
CREATE UNIQUE INDEX "delivery_zone_un_repli" ON "delivery_zone" ("is_fallback")
  WHERE "is_fallback";

-- RZ-3 — un entier d'ariary, de 0 (offerte) à 500 000 (`DELIVERY_FEE_MAX`).
ALTER TABLE "delivery_rate" ADD CONSTRAINT "delivery_rate_montant"
  CHECK ("amount" BETWEEN 0 AND 500000);

-- D1 — la première semence, quartiers déjà normalisés (`normaliserQuartier`).
-- `DO NOTHING` : une base déjà semée garde ce que le seed y a mis.
INSERT INTO "delivery_zone" ("id", "name", "neighborhoods", "transit_days", "position", "is_fallback")
VALUES
  ('01920000-0000-7000-8000-00000000d001', 'Tana centre',
   '["analakely","isoraka","antaninarenina","tsaralalana","behoririka","ambohijatovo","mahamasina","ampefiloha","faravohitra","ankadifotsy","andravoahangy","besarety","anosy","ambondrona","antsahavola","ambatonakanga","andohalo"]',
   1, 1, false),
  ('01920000-0000-7000-8000-00000000d002', 'Tana périphérie',
   '["ivandry","analamahitsy","ankorondrano","ambatobe","ambohipo","ankatso","ampitatafika","andoharanofotsy","itaosy","ambohimanarina","ambohibao","talatamaty","ivato","andraharo","anosizato","67ha","ankazomanga"]',
   1, 2, false),
  ('01920000-0000-7000-8000-00000000d003', 'Autres quartiers et villes',
   '[]',
   3, 3, true)
ON CONFLICT ("id") DO NOTHING;

-- D1 — référence : l'application lit, le seed (propriétaire) écrit.
REVOKE INSERT, UPDATE, DELETE ON "delivery_zone" FROM jp_app;
