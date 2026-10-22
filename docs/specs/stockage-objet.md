# Stockage objet des photos · spécification

> **Lot MVP n° 7** (hors backlog : prérequis de mise en production). Complète
> F1.1 (D4) : « un stockage objet (S3) remplira l'interface à la mise en
> production, sans que le module catalogue change d'une ligne ».

## 1. Ce qui existe — et ce qui manque

| Existe | Où |
|---|---|
| `Stockage { ecrire, url }`, la base ne garde que la **clé** | F1.1 (D4) |
| Le disque (développement), la mémoire (tests), `GET /medias/*` | F1.1 |

**Ce qui manque** : en production, des photos sur le disque d'une instance
seraient perdues au premier redéploiement et invisibles des autres instances.

## 2. Règles

**RO-1 — En production, un seau** : sans `S3_SEAU`, l'API refuse de démarrer.

**RO-2 — Avec un seau, tout est exigé** (`S3_POINT`, `S3_CLE_ID`,
`S3_CLE_SECRETE`, `S3_URL_PUBLIQUE`, en `https://`) ; `S3_REGION` vaut `auto`
par défaut (R2).

**RO-3 — Un fichier, une clé, pour toujours** : écrit avec un cache d'un an
(`immutable`) — une photo remplacée a une clé neuve.

**RO-4 — Une erreur du seau remonte** avec son statut et le motif renvoyé
(signature, droits), **jamais la clé secrète**.

## 3. Décisions techniques

**D1 — Cloudflare R2** : compatible S3, 10 Go gratuits, **aucun frais de
sortie** — ce qui compte pour des photos vues des milliers de fois.

**D2 — La signature AWS v4 écrite à la main** (`signerV4`, ~30 lignes,
`node:crypto`), éprouvée contre le vecteur « PUT Object » de la documentation
AWS. _Écarté_ : `@aws-sdk/client-s3` — plusieurs mégaoctets de dépendances pour
un seul appel (`PutObject`).

**D3 — Adressage par chemin** (`/{seau}/{clé}`), accepté par R2, MinIO et S3.

**D4 — `/medias/*` n'existe qu'en mode disque** : le seau sert ses fichiers
lui-même, par son adresse publique.

## 4. Mise en place (Cloudflare R2)

1. Tableau de bord Cloudflare › R2 › créer un seau `jp-photos`.
2. Seau › Paramètres › **Accès public** : activer l'adresse `r2.dev` (ou un
   domaine à soi) → `S3_URL_PUBLIQUE`.
3. R2 › **Gérer les jetons d'API** › créer un jeton « Lecture et écriture
   d'objets » limité au seau → `S3_CLE_ID`, `S3_CLE_SECRETE` ; le point de
   terminaison affiché → `S3_POINT`.
4. Les six valeurs dans l'environnement du serveur, jamais dans le dépôt.

## 5. Livré

`plateforme/stockage.ts` : `signerV4`, `stockageObjet` ; `plateforme/config.ts` :
`configStockage`, `CLES_STOCKAGE` ; `main.ts` choisit le stockage ;
`.env.example`. Tests : `test/stockage-objet.test.ts` (5).

**Hors périmètre** : la migration des photos déjà sur disque (aucune en
production) ; les URL signées (photos de signalement privées, à durcir avant
l'ouverture large — F6.4 D4).
