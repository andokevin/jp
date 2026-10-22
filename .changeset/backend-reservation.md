---
'@jp/api': minor
'@jp/contracts': minor
'@jp/i18n': minor
---

# F1.10 — le moteur de réservation

Issue #61. `POST/GET/DELETE /reservations` (compte ou invitée) ; RB1 sous
verrou de ligne ; file servie à la libération ; expiration par travail et à
la lecture ; suspension, reprise, consommation.
Revue : la file servie aussi à l'annulation d'une demande en file et à
chaque changement de stock ; plafonds de suspension et d'attente en file
(`duree_max_suspension_s`, `duree_max_file_s`) ; `RESERVATION_EN_PAIEMENT`,
`SERVICE_OCCUPE`.
