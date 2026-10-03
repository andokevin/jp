---
'@jp/api': patch
---

CORS autorise enfin `PATCH` et `DELETE`. `@fastify/cors` n'accepte que
`GET,HEAD,POST` par défaut : depuis un navigateur, `PATCH /identite/profil` et
les deux `DELETE /identite/sessions…` étaient refusés au préflight, et `fetch`
rejetait avec un `TypeError` que le client prenait pour une absence de réseau.
La liste des méthodes est désormais comparée, par test, à l'inventaire des
routes du module : une méthode nouvelle casse le test, pas le navigateur.

Correctif écrit dans une autre session et resté sur la branche F0.2 frontend,
jamais mergé dans `master`.
