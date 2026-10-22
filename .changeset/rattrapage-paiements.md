---
'@jp/api': minor
---

# F4.10 — Rattrapage des paiements

Issues #212 à #216. Toutes les deux minutes, les paiements restés en suspens
sont relus chez Papi : une notification perdue ou une acheteuse qui a fermé
l'application ne laissent plus d'argent pris sans commande payée. Une
tentative dont le lien n'a jamais été créé est refermée après 10 minutes, et
le stock reprend son minuteur.
