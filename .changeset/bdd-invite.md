---
'@jp/api': minor
---

# F0.10 — base de données : session invitée

Issue #547. Table `guest_session` (empreinte du jeton, durée, rattachement) et
clé étrangère depuis `reservation.guest_session_id`, qui ne désignait rien.
