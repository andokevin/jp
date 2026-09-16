# JP — Données personnelles et vie privée

## Cartographie

Ce document dit ce que JP stocke, ce qu'il ne stocke pas, et ce qu'il partage
avec des tiers. Il est mis à jour à chaque sprint qui touche à une donnée
personnelle.

**Aucune donnée n'est ajoutée à ce document sans qu'une décision produit
l'autorise.** Ce document est l'inventaire, pas la politique.

## Ce que JP stocke

| Table | Donnée | Finalité | Rétention |
|---|---|---|---|
| `user` | Email, prénom, langue, date de naissance, statut | Compte, authentification | Jusqu'à suppression du compte |
| `user` | Téléphone *(nullable)* | Contact de livraison | Idem |
| `session` | Empreinte du secret de rafraîchissement, IP, libellé d'appareil | Session multi-appareil | 180 jours max |
| `address` | Quartier, repères, téléphone destinataire | Livraison | Jusqu'à suppression |
| `verification_request` | Numéro Mobile Money **déclaré**, nom du titulaire **déclaré** | Vérification d'identité | Vie du compte |
| `verification_session` | Verdicts booléens, codes d'avertissement, statut prestataire | Vérification d'identité | Vie du compte |
| `identity_fingerprint` | HMAC du numéro de pièce d'identité | Anti-redépôt | Vie du compte |
| `journal_audit` | Acteur, action, cible, valeurs avant/après | Traçabilité légale | Illimité *(append-only)* |
| `ecriture_financiere` | Montants, dates, comptes | Traçabilité financière | Illimité *(append-only)* |

## Ce que JP ne stocke **pas**

- **Aucune image de pièce d'identité.** Ni CIN, ni passeport, ni selfie. Le flux
  de vérification est hébergé par le prestataire, les images ne traversent jamais
  l'API JP. *(Décision `DP-17`, spec F0.6 §D1.)*
- **Aucun champ extrait d'une pièce.** Ni nom, ni date de naissance, ni numéro de
  pièce, ni adresse. Le verdict est lu en mémoire, et seuls les booléens de
  résultat sont écrits. *(Décision `DP-17`, spec F0.6 §D3.)*
- **Aucun secret de paiement.** Ni code MVola, ni code Orange Money, ni PAN de
  carte.
- **Aucun mot de passe en clair.** Seule l'empreinte.

## Ce que JP partage avec des tiers

| Tiers | Donnée partagée | Finalité | Décision |
|---|---|---|---|
| **Didit** | Documents d'identité, selfie, nom déclaré du titulaire Mobile Money, `userId` *(UUID anonyme)* | Vérification d'identité | `DP-17` |
| **Opérateurs mobile money** | Numéro de téléphone, montant | Paiement | Décision en cours sur le module paiement |
| **Services de notification** | Numéro de téléphone, contenu du message | Envoi de SMS et push | À documenter |

## Le point sur Didit — ce qu'il peut corréler

**Décision `DP-17`.** Le paramètre `vendor_data` transmis à Didit porte
l'identifiant `userId` de JP — un UUID v7, qui ne dit rien par lui-même.

Ce que Didit peut faire : **corréler toutes les tentatives d'une même personne**,
dans la durée, à travers les différents flux auxquels elle participe. C'est
l'**effet recherché** — c'est ce qui fait tenir le filtrage AML dans le temps, et
c'est ce qui rend la reprise après abandon possible sans conserver d'URL de
session côté JP.

Ce que Didit ne peut pas faire : identifier la personne par son email, son
téléphone, ou son nom au-delà de ce que la pièce fournit — JP ne transmet aucun
de ces éléments à la plateforme. Didit voit un UUID, une pièce, un selfie, un nom
déclaré.

**Ce qu'on perd.** Un prestataire tiers peut, sur la durée, savoir qu'une même
personne a fait N tentatives de vérification. Il ne sait pas qui, mais il sait
combien, et quand. C'est un fait à nommer, pas à cacher.

## Suppression de compte

À la suppression d'un compte, JP efface :

- toutes les données de `user`, `session`, `address`, `verification_*` ;
- l'empreinte d'identité `identity_fingerprint`.

JP **conserve** :

- `journal_audit` et `ecriture_financiere` — obligation légale ;
- les faits agrégés, anonymisés, qui ne permettent pas de remonter à la personne.

## À documenter dans les prochains sprints

- Le partage avec les opérateurs de paiement *(sprint module paiement)*
- Le partage avec les services de notification *(sprint notifications)*
- La politique de rétention des métadonnées de livraison *(sprint livraison)*
- Le régime de conformité malgache applicable *(à vérifier auprès d'un juriste)*
