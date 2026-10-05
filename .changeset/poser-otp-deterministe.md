---
'@jp/api': patch
---

Tests : `poserOtp` pose toujours le code le plus récent de sa clé — l'égalité de milliseconde avec un code émis par le service rendait le test B2 de F0.15 aléatoire.
