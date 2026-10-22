---
'@jp/api': minor
'@jp/mobile': minor
'@jp/contracts': minor
'@jp/i18n': minor
---

# Lot MVP 6 — Ce que JP doit, et ce qu'il verse

Issues #632 à #635. Avec le compte unique, la boutique voit dans « Mon argent »
ce que JP lui doit : à verser (commandes reçues, sans signalement ouvert), en
attente, déjà versé, et ses mouvements. JP inscrit chaque virement mobile money
par une commande d'exploitation (`argent liste | reverser | rembourser`) —
jamais au-delà du disponible, rejouable par sa référence.
