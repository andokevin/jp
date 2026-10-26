---
'@jp/mobile': minor
'@jp/api': minor
'@jp/contracts': minor
---

# Les onglets : Accueil · Panier · Commandes · Moi

L'accueil connecté n'était qu'un écran provisoire : treize liens centrés sans
défilement (coupés en haut et en bas sur un téléphone de cinq pouces), du
vocabulaire de développement, et aucun moyen de se déconnecter.

- `app/(onglets)` : une barre d'onglets ; pastilles sur le panier et la cloche ;
  `/panier` et `/commandes` deviennent des onglets à la même adresse.
- « Accueil » : la marque, la cloche, les bandeaux de compte, le panier en
  cours, la place de la découverte. Défile.
- « Moi » : les réglages groupés (achats, compte, vendre, préférences,
  informations) et « Se déconnecter », confirmé.
- `POST /identite/deconnexion` (`auth.LOGOUT_PATH`) : coupe la session de cet
  appareil, sans preuve d'identité récente.
- « / » n'est plus qu'un aiguillage ; « Appareils connectés » devient la route
  `/appareils` ; `useSessionOuverte` partagé par les onglets, `compte/` et
  `/appareils`.
