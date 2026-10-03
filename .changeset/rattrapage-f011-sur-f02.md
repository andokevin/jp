---
'@jp/identite': patch
'@jp/mobile': patch
---

# F0.11 — rattrapage : branché sur `master` et sur le frontend F0.2

Les six commits F0.11 venaient d'une session locale, écrite avant F0.2 et
contre une autre version de F0.6/F0.7. Quatre adaptations :

- **Migrations redatées** `20261003090000` / `20261003090100`, après
  `20261003080000_f0_6_verification_garanties`. Datées du 27/09, elles
  passaient AVANT la migration qui crée le déclencheur
  `verification_request_refus_definitif_fige` : celle-ci l'aurait recréé par
  dessus, et l'assouplissement exigé par l'anonymisation aurait été perdu
  sans erreur.
- **`definitive_refusal` → `final_refusal`**, le nom posé par la migration
  F0.6 #14 (migration, `down.sql`, deux tests).
- **La preuve d'identité de la suppression est celle de F0.2** (`PreuveMontee`
  + `EcranPreuveIdentite`, décision D10) au lieu d'une seconde modale. Le
  hook n'en reçoit que l'issue : `proofDone` remplace `prove` et
  `requestProofCode`. L'écran F0.2 prend une `explication` et un
  `texteHorsLigne` facultatifs : sans eux, la suppression aurait affiché la
  phrase des appareils.
- **Un seul client API** : `creerClientApi` (`noyau/client-api.ts`) sert
  l'accueil et la pile « Mon compte » ; l'adresse du compte vient de
  `compteLocal()` (F0.2) au lieu d'une seconde clé `jp.session.email`.
