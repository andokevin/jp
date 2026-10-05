---
'@jp/api': minor
'@jp/i18n': patch
---

# F0.15 — backend : changement d'adresse email

Issue #561. `/moi/email/changement` en quatre pas (code à l'ancienne, code à la
nouvelle, bascule), l'adresse prise refusée seulement après la preuve de la
nouvelle boîte, l'ancienne prévenue avec un lien de contestation de sept jours
(`/identite/email/contester`). Les codes à clé sont communs à F0.3 et F0.15.
