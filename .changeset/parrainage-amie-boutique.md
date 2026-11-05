---
'@jp/contracts': minor
'@jp/api': minor
'@jp/mobile': minor
'@jp/i18n': minor
---

V2-9 — le parrainage (F7.12), acheteuse et boutique.

Moi › Parrainage donne deux codes (`JP` + 6 caractères sans ambiguïté) :
inviter une amie, inviter une boutique. L'amie qui saisit le code avant sa
première commande a 10 % (plafond 10 000 Ar) sur cette commande ; R-U7 : sur
une ligne déjà en promotion, seule la meilleure des deux remises compte.
Quand cette commande est confirmée, la marraine reçoit un bon de 5 000 Ar
valable 90 jours, appliqué seul à sa prochaine commande d'au moins
10 000 Ar, et rendu si elle l'annule avant paiement. Quand une boutique
invitée fait sa première vente, la commission de la boutique marraine est
divisée par deux pendant 30 jours. Tout est payé par JP : la boutique touche
son dû complet, la remise est inscrite au débit de JP (`remise_parrainage`)
et contre-passée si la commande est remboursée. Montants réglables par les
paramètres `parrainage_*`. Le récapitulatif de commande affiche « Réduction
parrainage » et « Bon de parrainage ».
