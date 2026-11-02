---
'@jp/api': minor
'@jp/contracts': minor
'@jp/i18n': minor
'@jp/mobile': minor
---

# C4M, second moyen de paiement (Papi conservé)

L'acheteuse garde la page Papi (MVola, Orange Money, Airtel Money, carte) et
peut aussi **payer avec MVola dans l'application** : elle saisit son numéro,
la demande arrive sur son téléphone, elle confirme avec son code secret.

- `POST /commandes/:id/paiement` accepte `{ provider: 'c4m', phone }` ; sans
  corps, Papi comme avant. Clé d'idempotence C4M = notre référence de
  tentative. Un paiement vivant chez l'autre prestataire : 409.
- `POST /paiements/c4m/webhook` : signature HMAC-SHA256 sur le corps brut,
  horodatage à 5 min ; le corps n'est qu'un signal, la relecture
  `GET /payments/{id}` décide. `GET /paiements/moyens`.
- Confirmation tardive (demande expirée puis confirmée) : rattrapée par le
  webhook ou le filet de fond ; livrée si possible, sinon remboursement dû.
- Config : `C4M_CLE`, `C4M_WEBHOOK_SECRET` (ensemble), `C4M_URL_BASE`.
- Mobile : « Payer avec MVola dans l'application », la feuille du numéro,
  l'attente « confirmez sur votre téléphone » relue toutes les 4 s.
