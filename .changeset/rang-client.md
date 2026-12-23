---
'@jp/contracts': minor
'@jp/api': minor
'@jp/mobile': minor
'@jp/i18n': minor
---

V2-11 — le rang client (F7.18), les paliers (F7.6), « Mes clientes » (F7.5)
et mon palier côté acheteuse (F7.19).

À chaque commande confirmée, le journal R-R11 reçoit une ligne (un rejeu
n'ajoute rien) et le rang de la cliente chez CETTE boutique est recalculé
(R-R1). Seules les commandes confirmées des 12 derniers mois comptent :
1 point par 1 000 Ar, 10 points par commande, moins 20 points par commande
annulée après paiement (R-R3). Paliers par défaut, renommables et
modifiables : Bronze 1 commande, Argent 3 ou 100 000 Ar, Or 6 ou
300 000 Ar, VIP 12 ou 800 000 Ar. La fidélisation est active par défaut et
désactivable (R-R4). Chaque nuit, la file `rang-client` rattrape le
journal, fait descendre les paliers dont la fenêtre a glissé, et prévient
la cliente 30 jours avant une perte (R-R10).

Mes articles › Mes clientes : par rang, meilleures du mois ou récentes,
filtre par palier et « inactives depuis 3 mois » ; la phrase du calcul est
affichée. En dessous de cinq clientes, un message plutôt qu'un classement
(R-R6). La fiche : commandes chez la boutique, tailles, articles préférés,
signalements, annulations, échéance du palier, note privée jamais visible
de la cliente. Mes paliers : activer, renommer, seuils, 2 à 6 paliers.
Sur la vitrine, la cliente connectée voit « Vous êtes cliente Or chez
Miora » et ce qui lui manque pour le palier suivant ; une montée de palier
lui est annoncée. Aucun avantage n'est encore affiché : il viendra avec
les promotions ciblées (F7.24, R-R9).
