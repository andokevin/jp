-- F0.9 — le mode économie de données, gardé sur le compte (issue #542).
-- Spec : docs/specs/F0.9-economie-donnees.md §3, RE-6.
--
-- Un booléen et non un énuméré : deux états. Un troisième (« auto ») est ce que
-- RE-3 écarte — le réseau lent PROPOSE la bascule, il ne la fait pas.
-- `NOT NULL DEFAULT false` : une seule forme pour « désactivé » ; les comptes
-- existants le sont, comme leurs appareils qui n'ont jamais écrit la préférence.
ALTER TABLE "app_user" ADD COLUMN "data_saver" BOOLEAN NOT NULL DEFAULT false;
