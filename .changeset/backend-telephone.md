---
'@jp/api': minor
'@jp/i18n': patch
---

# F0.16 — backend : téléphone en contact de livraison

Issue #567. `/moi/telephone` : le numéro normalisé, vérifié par un code SMS ;
un numéro déjà vérifié ne coûte aucun SMS ; un SMS qui ne part pas n'empêche
rien. Envoi de SMS journalisé (coût, référence) par un fournisseur injecté.
