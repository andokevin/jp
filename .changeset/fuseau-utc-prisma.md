---
'@jp/api': patch
---

# Dates Prisma justes quel que soit le fuseau du serveur

L'adaptateur PostgreSQL de Prisma écrit un `DateTime` sans décalage horaire.
Sur un serveur réglé sur `Indian/Antananarivo`, chaque date écrite par Prisma
dans une `timestamptz` partait avec **trois heures d'écart** — invisible pour
Prisma, qui la relisait avec la même erreur, mais fausse pour tout autre
lecteur : `now()` en SQL, un rapport, la réconciliation F0.6 qui compare
`last_checked_at` à l'horloge de la base.

`creerClient` impose désormais `TimeZone=UTC` à chaque connexion
(`options: '-c TimeZone=UTC'`). Retenu plutôt que « régler le serveur en UTC » :
un réglage de serveur se perd à la réinstallation, celui-ci voyage avec le code.

Trouvé en rejouant les tests F0.6 sur un PostgreSQL réglé à l'heure malgache ;
`test/db-fuseau.test.ts` le prouve, et échoue sans le correctif.
