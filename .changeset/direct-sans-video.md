---
'@jp/contracts': minor
'@jp/api': minor
'@jp/mobile': minor
'@jp/i18n': minor
---

V2-4a — le direct, sans la vidéo.

- **Boutique** : « Mes directs », « Préparer un direct » (titre, quand, articles
  en ligne choisis), puis le panneau — passer en direct, pause, terminer ;
  « Montrer » met un article à l'écran avec son disponible à l'instant ; les
  réservations en cours, en file, payées ; le chat avec modération (appui
  long : masquer) ; à la fin, le bilan (vendus, chiffre, durée, expirées, et
  les articles montrés jamais pris).
- **Acheteuse** : l'écran du direct — l'article à l'écran et « Je prends »
  (la même feuille et la même réservation que la fiche, origine `direct`,
  10 minutes), les autres articles de la soirée, le chat. Relu toutes les
  3 s, à l'arrêt quand l'application est en arrière-plan.
- Accueil : « En direct maintenant » ; vitrine : un direct s'ouvre d'un
  appui ; les abonnées sont prévenues au premier démarrage.
- La vidéo passe par l'interface `PrestataireVideo`, factice pour l'instant
  (V2-4b : le prestataire choisi).

Migration `20261107100000_direct` : un seul direct vivant par boutique
(index unique partiel), dates obligatoires selon l'état, longueurs du titre
et des messages, index de relecture du chat. « Je prends » en direct n'est
accepté que pendant le direct.
