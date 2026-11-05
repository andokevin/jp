# Héberger JP et construire l'application (EAS)

Ce guide met l'API en ligne et produit un APK Android installable. Il se suit dans l'ordre ; chaque étape dit quoi vérifier avant de passer à la suivante.

## L'architecture retenue

| Pièce | Service | Pourquoi |
|---|---|---|
| API + travailleurs | **Render**, région Francfort (`render.yaml`) | Un déploiement par `git push`, HTTPS fourni, la région la plus proche de Madagascar chez Render |
| PostgreSQL 17 | **Neon**, région AWS Francfort (`eu-central-1`) | Rôles multiples (JP en exige deux : propriétaire et `jp_app`), même centre de données que Render |
| Redis (files BullMQ) | **Render Key Value** (dans `render.yaml`) | À côté de l'API, `noeviction` réglé |
| Photos | **Cloudflare R2** | Compatible S3 (déjà géré par l'API) et **aucun frais de sortie** : une photo vue mille fois ne coûte rien de plus |
| Courriels (codes de connexion) | **Brevo** | Déjà intégré |
| Application | **EAS Build** (Expo) | APK de test (`preview`), puis Play Store (`production`) |

**Méthode écartée — tout chez un seul hébergeur :** Render propose PostgreSQL, mais la création d'un second rôle n'y est pas garantie. Or l'API refuse de démarrer avec le rôle propriétaire : c'est une garantie voulue (`jp_app` ne peut pas supprimer de lignes).

**Coût.** Chaque service a une offre gratuite ou d'essai, mais l'API et les travailleurs demandent l'offre *Starter* de Render : la commande de migration avant déploiement n'existe que sur les offres payantes. Vérifiez les tarifs du jour sur chaque site.

> **Les secrets** (clés, mots de passe, adresses de base de données) ne s'écrivent **que** dans les tableaux de bord et dans votre `.env` local. Jamais dans le dépôt, jamais dans une conversation.

---

## 1. La base : Neon

1. Créez un compte sur neon.tech, puis un projet **`jp`**, région **AWS Europe Central 1 (Frankfurt)**, PostgreSQL **17**.
2. Copiez l'adresse de connexion du rôle propriétaire (`neondb_owner`), version **directe**, sans `-pooler` dans le nom d'hôte. C'est `DATABASE_URL`.
3. Composez `DATABASE_URL_APP` : même hôte, même base, utilisateur `jp_app`, avec un mot de passe long que **vous choisissez maintenant** :
   `postgresql://jp_app:<mot-de-passe>@<hôte>/neondb?sslmode=require`
4. Sur votre PC, dans `~/jp/.env`, remplacez **temporairement** `DATABASE_URL` et `DATABASE_URL_APP` par ces deux adresses. Gardez une copie des valeurs locales pour les remettre après.
5. Depuis `~/jp` :
   ```bash
   pnpm exec prisma migrate deploy   # crée les tables (et le rôle jp_app)
   pnpm db:role                      # pose le mot de passe de jp_app et vérifie la connexion
   pnpm db:seed                      # catégories, zones de livraison, paramètres
   ```
   ✅ Vérification : `db:role` affiche « connexion vérifiée en tant que jp_app ».
6. Remettez les adresses locales dans `.env`.

## 2. Les photos : Cloudflare R2

1. Sur dash.cloudflare.com, ouvrez **R2**, puis créez un seau (« bucket ») **`jp-medias`**.
2. Dans les réglages du seau, activez l'**accès public** : le sous-domaine `r2.dev`, ou votre domaine si vous en avez un. L'adresse obtenue est `S3_URL_PUBLIQUE`.
3. Dans **R2 › Gérer les jetons d'API**, créez un jeton « Lecture et écriture d'objets » limité à `jp-medias`. Notez :
   - l'**ID de clé d'accès** : `S3_CLE_ID` ;
   - la **clé secrète** : `S3_CLE_SECRETE` ;
   - le **point de terminaison** `https://<id-compte>.r2.cloudflarestorage.com` : `S3_POINT`.
4. `S3_SEAU` = `jp-medias` et `S3_REGION` = `auto`.

## 3. Les courriels : Brevo

Reprenez la clé API Brevo que vous utilisez déjà (`BREVO_CLE`) et une adresse d'expéditeur **vérifiée** dans Brevo (`BREVO_EXPEDITEUR`). En production, l'API refuse de démarrer sans elles : les codes de connexion partent par courriel.

## 4. L'API : Render

1. Fusionnez les PR sur `master` (voir l'ordre dans la dernière PR), puis poussez.
2. Sur dashboard.render.com, cliquez **New › Blueprint**, choisissez le dépôt `andokevin/jp`, branche `master`. Render lit `render.yaml` et propose trois services : `jp-api`, `jp-travailleurs` et `jp-redis`.
3. Render demande les valeurs marquées `sync: false` (groupe **`jp-commun`**) :

   | Variable | Valeur |
   |---|---|
   | `DATABASE_URL`, `DATABASE_URL_APP` | celles de l'étape 1 |
   | `JP_URL_WEB` | l'adresse du site web ; à défaut, provisoirement `https://jp-api.onrender.com` |
   | `BREVO_CLE`, `BREVO_EXPEDITEUR` | étape 3 |
   | `S3_*` | étape 2 |
   | `PAPI_CLE` et `PAPI_URL_NOTIFICATION` | facultatives ; `PAPI_URL_NOTIFICATION` = `https://jp-api.onrender.com` |
   | `C4M_CLE`, `C4M_WEBHOOK_SECRET` | facultatives |
   | `EXPO_ACCESS_TOKEN` | facultative (sécurité renforcée des push) |

   Une variable de paiement laissée vide coupe ce moyen de paiement, sans erreur.
4. Lancez la création. Le premier déploiement construit l'image (quelques minutes), applique les migrations, puis démarre.
   - ✅ Vérification : `https://jp-api.onrender.com/sante` répond `{"etat":"ok"}`. Si Render a donné un autre nom au service, notez l'adresse exacte : elle sert à l'étape 5.
   - ✅ Dans les journaux de `jp-travailleurs` : aucune erreur au démarrage.
5. **Liens partagés** : `JP_URL_PARTAGE` vaut `https://jp-api.onrender.com` dans `render.yaml`. Si Render a donné un autre nom au service, corrigez-la. Un lien partagé (`…/p/abcd2345`) doit ouvrir une page avec la photo et le bouton « Ouvrir dans JP ».
6. **Webhooks des paiements** : déclarez `https://jp-api.onrender.com/paiements/c4m/webhook` dans l'espace C4M, et l'URL de notification Papi si vous l'utilisez.
7. (Facultatif) **Données de démonstration** : depuis votre PC, avec `.env` pointé sur Neon **et** les variables `S3_*` de R2, lancez `pnpm db:demo`, puis remettez votre `.env` local.

Chaque `git push` sur `master` redéploie automatiquement, migrations comprises.

## 5. L'application : EAS Build

1. Installez l'outil et connectez-vous (compte expo.dev) :
   ```bash
   npm install -g eas-cli
   eas login
   ```
2. Vérifiez l'adresse de l'API gravée dans l'application : `apps/mobile/eas.json`, clé `EXPO_PUBLIC_API_BASE` des profils `preview` et `production`. Elle vaut `https://jp-api.onrender.com` ; corrigez-la si l'adresse Render est différente.
3. Depuis `~/jp/apps/mobile` :
   ```bash
   eas init            # relie le projet (identifiant déjà dans app.json : acceptez)
   eas build --platform android --profile preview
   ```
   - Lors du premier build, EAS propose de **générer la clé de signature Android** : acceptez, il la garde pour vous.
   - ✅ À la fin, un lien et un QR code mènent à l'**APK** : ouvrez-le sur le téléphone et installez-le (autorisez « sources inconnues »).
4. **Notifications push sur Android** : il faut un projet Firebase.
   - Récupérez son fichier `google-services.json` et la clé de compte de service FCM V1.
   - Envoyez la clé avec `eas credentials`, sous Android, « Google Service Account Key for FCM V1 ».
   - Sans cela, l'application fonctionne, mais aucune notification n'arrive sur le téléphone. Elles restent visibles dans l'écran « Notifications ».
5. Pour le Play Store, plus tard : `eas build --platform android --profile production` produit un `.aab`, puis `eas submit`.

## 6. Si quelque chose ne va pas

| Symptôme | Cause probable |
|---|---|
| Render : le déploiement échoue à `preDeployCommand` | `DATABASE_URL` fausse, ou adresse `-pooler` au lieu de l'adresse directe |
| `jp-api` redémarre en boucle | Une variable obligatoire manque : le journal la nomme (« … est obligatoire en production ») |
| `DATABASE_URL_APP est absent` ou « authentification échouée » | L'étape 1.5 (`pnpm db:role`) n'a pas été faite, ou le mot de passe diffère |
| L'APK affiche « pas de connexion » | `EXPO_PUBLIC_API_BASE` ne correspond pas à l'adresse Render ; il faut reconstruire l'APK après correction |
| Photos qui ne s'affichent pas | Accès public R2 non activé, ou `S3_URL_PUBLIQUE` incorrecte |
| Codes de connexion qui n'arrivent pas | Expéditeur non vérifié dans Brevo |
