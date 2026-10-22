---
'@jp/api': minor
'@jp/mobile': minor
'@jp/web': minor
'@jp/contracts': minor
---

# F4.1 — Paiement par Papi, compte unique (v1)

Issues #177 à #182. Une commande en attente se paie sur la page sécurisée de
Papi (MVola, Orange Money, Airtel Money, carte) ; l'argent arrive sur le
compte de JP, le grand livre note ce qui est dû à chaque boutique. La
notification n'est qu'un signal : la relecture du lien chez Papi décide.
