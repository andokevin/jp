---
'@jp/mobile': patch
'@jp/identite': patch
---

Vérification boutique (F0.6) : les tons, les cibles tactiles et les tailles de
l'écran de statut quittent le composant React Native pour un `theme.ts` pur,
éprouvé sans téléphone — contraste 4,5:1, cible de 48 dp, aucun ton emprunté à
la couleur d'action (D-22), liens profonds menant à une route existante. Les
libellés gagnent leurs budgets de largeur dans les deux langues (48 caractères
pour un titre, 34 pour un bouton).

Repris de la branche F0.6 frontend, où il était resté sans être mergé. Les
quatre clés d'erreur qu'il ajoutait (`error.verification_*`) ne sont pas
reprises : le backend F0.6 en a livré l'équivalent sous `verification.*`.
