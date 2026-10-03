---
---

# F0.7 — conception : badge boutique vérifiée

L'étape de conception de F0.7 est faite, sans code : deux spécifications dans
`docs/specs/`.

## La phrase du badge était fausse

« Identité et compte mobile money vérifiés par JP » promettait ce que personne
ne contrôle. Depuis F0.6, le titulaire du compte Mobile Money est **déclaré**,
puis confronté à la pièce : cela prouve une déclaration cohérente, pas une
propriété (`DP-17`). La nouvelle phrase dit seulement ce qui est vérifié :
« L'identité de la personne derrière cette boutique a été vérifiée par JP :
pièce d'identité et photo du visage. » Le cahier des charges §5.1.3 et le
mini-plan sont corrigés.

## Ce qui a été tranché

- **Une source** : `shop.verification_status = 'verified'`, calculée à la
  lecture, jamais recopiée dans une colonne `badge`.
- **Le contrat expose `verifiee: boolean`, pas le statut** : « cette boutique a
  été refusée » ne doit pas devenir lisible par toutes les acheteuses.
- **Dans les projections de liste**, pour qu'un fil de 50 cartes ne fasse pas
  51 requêtes. Un test transverse garde la règle.
- **Sur la facture, le badge est figé à l'émission** : une pièce justificative
  dit ce qui était vrai le jour de la vente. La colonne sera posée par l'épique
  04, qui écrit la facture.
- **Un composant unique, violet** (`R-Z2`). La primitive `badge()` n'a pas de
  ton violet : il faudra en ajouter un.
- **Un seul badge** (`DP-01`), et aucune mention « non vérifiée ».

## Ce qui reste ouvert

Le libellé malgache : `R-Z2` dit « Mpivarotra azo antoka » (« vendeur digne de
confiance »), le parcours F0.6 livré dit « Fivarotana voamarina » (« boutique
vérifiée »). Le premier promet plus que ce qui est vérifié. À arbitrer avant
l'étape design.
