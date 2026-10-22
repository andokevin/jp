---
'@jp/api': minor
---

# Lot MVP 7 — Les photos dans un stockage objet

En production, les photos vont dans un seau compatible S3 (Cloudflare R2) au
lieu du disque du serveur, qui les perdrait au premier redéploiement. La
signature des requêtes est écrite sans dépendance et éprouvée contre le
vecteur de la documentation AWS. Sans seau, l'API refuse de démarrer en
production.
