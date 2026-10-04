---
'@jp/contracts': minor
'@jp/api': minor
---

# F0.10 — backend : liste blanche et session invitée

Issue #549. Toute route exige un compte sauf `PUBLIQUE` / `INVITE` ;
`POST /invites` ; `guestToken` dans `otp/verifier` et `connexion`, qui
rattache les réservations invitées vivantes au compte ouvert.
