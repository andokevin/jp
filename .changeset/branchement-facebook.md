---
---

# `DP-20` — On se branche sur Facebook, on ne lui dispute pas l'audience

Aucun code. Une décision produit, trois fonctionnalités neuves, une relevée de
rang, et un critère ajouté au choix du prestataire vidéo.

## La décision

**Le direct reste dans JP. Facebook reçoit la vidéo et les petites publications ;
JP prend la commande, le paiement, la livraison et l'historique.** Le produit ne
demande pas à une boutique de déplacer son audience — il lui demande de coller un
lien.

## Ce qui change

| | |
|---|---|
| `F2.21` **rediffusion** | `P2 · cadre` → **`P1 · complet`**. Le téléphone envoie une seule fois vers JP ; le prestataire republie vers Facebook Live. L'objection du débit montant tombe. |
| `F2.23` **annonce de direct** 🆕 | visuel et légende exportables, à la programmation **et au démarrage** — `F2.2` ne prévient que les abonnés, c'est-à-dire les gens déjà sur JP |
| `F14.22` **export d'un clip** 🆕 | la vidéo sort en **fichier**, composée **sur le téléphone**. `F7.11` partage une adresse, et le fil Facebook enterre les liens sortants. |
| `F14.23` **lien traçable** 🆕 | section « hors de JP » dans `F14.17` : visites et ventes par canal, **jamais additionnées** aux vues internes |

## Les trois invariants

**Le montage se fait sur l'appareil.** La source y est déjà ; un fichier renvoyé
par le serveur ferait payer deux fois le volume. C'est pour cette raison que le
**direct pré-enregistré hébergé par JP a été écarté** — double transfert, stockage
et transcodage, pour un résultat commercial inférieur au direct qu'il remplaçait.

**Le direct JP est la source de vérité.** Une rediffusion qui échoue n'interrompt
jamais le direct, et son erreur ne doit pas ressembler à une erreur de direct.

**On ne compte que ce qu'on voit.** Les vues d'un clip publié sur Facebook sont
chez Facebook. JP compte les visites sur son lien et les commandes **payées**.

## Ce qui reste dehors, et pourquoi

Publier automatiquement sur la page Facebook *(API Graph,
`pages_manage_posts`, App Review Meta)* et récupérer les commentaires Facebook.
Le premier ne se justifie qu'une fois que `F14.23` aura montré que le canal
convertit ; le second ferait croire qu'une commande annoncée en commentaire est
une commande JP.

## Effets sur le dépôt

- **Décision ouverte n° 5 fermée** — « `F2.21` : pont d'acquisition ou frein à la
  migration ? » tranchée en faveur du branchement.
- **CDC §7.1** — « sait relayer vers une destination RTMPS externe » devient un
  critère de sélection du prestataire vidéo en J0, au même rang que le
  transcodage.
- **261 → 264 fonctionnalités** au backlog et au plan ; `pnpm couverture` reste
  vert, sans manque ni orphelin. `pnpm issues:generer` produit 1 301 issues.
- **Aucune migration** : `share_link` et `live_stream.facebook_rebroadcast`
  existent déjà. `F2.21` en ajoutera une (`shop.facebook_stream_url`,
  `shop.facebook_stream_key` chiffrée, `live_stream.rebroadcast_ref`) au moment
  de sa réalisation.
