# Lot MVP 1 — Les courriels partent vraiment (Brevo) · spécification

> Lot du MVP « mode test produit ». Posé sur F0.1 (connexion par code),
> F0.3 (récupération), F0.14 (RD-4, anti-énumération) et F0.15 (changement
> d'adresse).

## 1. Ce qui manquait

Aucun courriel ne partait : le code de connexion n'existait que dans le
journal du serveur, en développement (`OTP_EN_CLAIR=1`). En production,
personne n'aurait pu se connecter.

## 2. Règles

**RB-1 — Chaque code à six chiffres destiné à une adresse part par
courriel** : connexion et inscription, code de récupération (F0.3), codes du
changement d'adresse (F0.15). Les codes de téléphone restent au SMS (F0.16).

**RB-2 — La demande ne dit pas si l'adresse a un compte** (R-C9, F0.14 RD-4) :
l'envoi part **sans faire attendre la réponse** ; une adresse sans compte ne
reçoit rien, en le même temps de réponse.

**RB-3 — Une panne du fournisseur ne bloque pas l'écran** : la demande répond,
l'échec est journalisé sans l'adresse ; la personne redemande un code.

**RB-4 — Le courriel est dans la langue de la demande** (en-tête de langue),
malgache par défaut : le code dans le sujet (lisible sans ouvrir), la durée
de validité dans le texte.

**RB-5 — En production, sans clé Brevo, l'API refuse de démarrer.**

## 3. Décisions techniques

**D1 — Brevo, par son API HTTP** (`POST /v3/smtp/email`, la clé dans
l'en-tête `api-key`), avec `fetch` : aucune dépendance. _Écarté_ : le SMTP
(une bibliothèque de plus, une connexion à tenir) et le SDK Brevo.

**D2 — Le fournisseur est branché une fois, au démarrage**
(`brancherCourriel` dans `main.ts`). Les codes partent de quatre endroits du
module `identite`, au fond de services qui ne reçoivent pas de dépendances ;
un paramètre de plus traverserait six signatures et trois enregistrements de
routes pour un objet qui ne change pas pendant la vie du processus. Un test
y branche un faux.

**D3 — Sans attendre, sans file** : la promesse d'envoi n'est pas attendue
(`envoyerSansAttendre`). _Écarté_ : écrire le courriel dans `notification`
pour qu'un travail l'envoie — le code y serait en clair, alors qu'`otp_code`
n'en garde que l'empreinte.

## 4. Configuration

```
BREVO_CLE=…              # Brevo › SMTP & API › Clés API — dans .env seulement
BREVO_EXPEDITEUR=…       # adresse d'envoi vérifiée chez Brevo
BREVO_NOM_EXPEDITEUR=JP  # facultatif
```

## 5. Livré

- `notification/courriel.ts` : `FournisseurCourriel`, `brevo`,
  `FOURNISSEUR_COURRIEL_DEV`, `brancherCourriel`, `envoyerSansAttendre`,
  `courrielCode` ; exportés par la façade.
- `plateforme/config.ts` : `configCourriel`, `CLES_COURRIEL`.
- `identite/service.ts` (`demanderCode`) et `identite/codes.ts`
  (`emettreCode`) : l'envoi.
- `@jp/i18n` : `email.code.subject`, `email.code.body` (en, fr, mg).
- `.env.example` : les trois variables.
- Tests : `test/courriel.test.ts` (11).

## 6. Hors périmètre

Les avertissements de sécurité déjà écrits en attente (`notification`,
canal `email`, F0.15) : ils seront envoyés par un travail qui lit ces lignes ;
un courriel mis en forme (HTML) ; le suivi de délivrance (webhooks Brevo).
