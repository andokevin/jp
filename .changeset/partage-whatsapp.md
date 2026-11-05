---
'@jp/contracts': minor
'@jp/api': minor
'@jp/mobile': minor
'@jp/i18n': minor
---

V2-8 — partager vers WhatsApp, Messenger et Facebook (F7.11).

Sur une fiche, une vitrine ou un direct, « ↗ Partager » ouvre une feuille qui
montre d'abord ce que la personne verra (photo, titre, ligne), puis
WhatsApp, Messenger, Facebook et Autres. Chaque partage crée un lien court
`/p/:code` : il rend l'aperçu Open Graph, ouvre l'application et compte les
ouvertures (pas celles des robots d'aperçu). Une cible disparue rend une page
d'état utile (410), un code inconnu une page claire (404). Aperçu des
directs : `/d/:id`. Hors ligne, le lien long part quand même. Nouvelle
variable `JP_URL_PARTAGE` (adresse publique des liens).
