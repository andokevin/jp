---
'@jp/api': minor
'@jp/contracts': minor
'@jp/i18n': minor
'@jp/mobile': minor
---

# Les retraits des boutiques

La boutique demande elle-même un retrait depuis « Mon argent » : minimum
5 000 Ar (`retrait_minimum_ar`), versé sous 48 h (`retrait_delai_h`), frais
d'envoi à la charge de JP, uniquement vers son numéro mobile money vérifié.

- `POST /boutique/retraits` (idempotent) et `GET /boutique/retraits` : six
  règles — vérifiée et numéro posé, minimum, au plus le disponible, un seul
  retrait en cours (aussi garanti par la base), clé d'idempotence, erreurs
  nommées et traduites.
- Table `withdrawal` ; un retrait demandé bloque son montant (le disponible
  le retranche), sans écriture au grand livre jusqu'au versement.
- L'équipe : `argent retraits`, `payer-retrait <id> <réf>` (écriture
  `reversement` et notification), `refuser-retrait <id> <motif>` (montant
  rendu, motif notifié), `rapprochement` (à comparer au solde du prestataire).
- Mobile : bouton « Retirer », feuille montant / destination masquée / délai,
  retrait en cours, « Mes retraits » avec leur statut.
