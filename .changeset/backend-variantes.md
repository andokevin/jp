---
'@jp/api': minor
'@jp/contracts': minor
'@jp/i18n': minor
---

# F1.2 — backend des variantes

Issue #44. `PUT /boutique/articles/:id/variantes` remplace la grille d'un
article : quantité cible par variante écrite comme un mouvement
(`stock.ajuster`), refus `VARIANTE_RESERVEE` sous le réservé, variante retirée
archivée. La création accepte une grille au lieu d'une quantité. L'empreinte
d'idempotence porte désormais la méthode et le chemin.
