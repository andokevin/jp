-- F1.10 — réservation temporaire du stock (issue #59).
-- Spec : docs/specs/F1.10-reservation.md §2 RR-5, RR-8, §3 D3.
--
-- Le dernier filet de RB1 existe depuis l'étape 8 : CHECK réservé ≥ 0 et
-- réservé ≤ stock sur `variant`. Cette migration ajoute ce que la file et la
-- suspension exigent.

-- RR-5 — une demande en file n'a pas d'échéance : son temps ne court qu'une
-- fois servie. Active ⇒ datée.
ALTER TABLE "reservation" ALTER COLUMN "expires_at" DROP NOT NULL;
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_active_datee"
  CHECK ("status" <> 'active' OR "expires_at" IS NOT NULL);

-- RR-8 — seule une réservation active se suspend.
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_suspension_active"
  CHECK ("suspended_since" IS NULL OR "status" = 'active');

-- D3 — le rang est un numéro croissant par variante.
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_rang_positif" CHECK ("rank" >= 0);

-- RR-6 — « servir la file » lit les demandes en file d'une variante, dans
-- l'ordre du rang. Partiel : la file est courte, l'historique long.
CREATE INDEX "reservation_file_idx" ON "reservation" ("variant_id", "rank")
  WHERE "status" = 'queued';

-- RR-4 (une réservation vivante par porteur et par variante) n'est PAS un
-- index unique : le rattachement d'une session invitée à un compte (F0.10)
-- réunirait deux réservations légitimes et échouerait. Le service la tient,
-- sous le verrou de la variante.
