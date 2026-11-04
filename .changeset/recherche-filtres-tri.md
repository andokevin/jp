---
'@jp/api': minor
'@jp/contracts': minor
'@jp/mobile': minor
---

# V2-1 — rechercher, filtrer, trier (F8.2, F8.3, F8.4, F8.8)

- `GET /decouverte` accepte `q` (nom, marque, description ; sans accents, en
  début de mot, chaque mot exigé), `tailles` (au moins une disponible),
  `prixMin`/`prixMax`, `etats` et `tri` (`recent`, `prix_croissant`,
  `prix_decroissant`) ; la réponse donne les tailles en vente (`sizes`) et,
  si un filtre est posé, le nombre de résultats (`count`).
- Base : colonne générée `article.search_vector` (configuration `simple`,
  accents retirés par `translate`, sans extension) et son index GIN ; un
  index pour le tri par prix. Pagination par curseur propre à chaque tri.
- Mobile : la barre de recherche (350 ms de silence avant l'envoi), les
  recherches récentes sur l'appareil, la feuille « Filtres » (taille,
  budget, état, tri), le nombre de résultats et « Tout effacer ».
