---
'@jp/contracts': minor
'@jp/api': minor
'@jp/mobile': minor
'@jp/i18n': minor
---

V2-6 — les questions publiques sur une fiche (F1.20).

Sous chaque fiche, « Questions (n) » : les trois premières (les répondues
d'abord), « Voir les n questions », et « Posez votre question » (avec un
compte). Un numéro de téléphone ou une invitation sur une autre messagerie
est refusé avec la raison, avant l'envoi et par le serveur. La boutique est
prévenue ; dans « Questions des clientes », elle répond (publiquement), modifie
sa réponse ou masque une question ; l'acheteuse est prévenue de la réponse.
Migration `20261108100000_questions` : réponse datée, longueurs bornées,
index des questions sans réponse.
