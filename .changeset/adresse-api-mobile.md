---
'@jp/mobile': patch
---

# L'adresse de l'API lue comme Expo l'attend

`baseApi` lit `EXPO_PUBLIC_API_BASE` en toutes lettres quand la lecture par
clé ne trouve rien : Expo ne remplace la variable que sous cette forme, et
l'APK partait sans adresse. En développement, le terminal d'Expo écrit
l'adresse utilisée, chaque requête de l'application (départ, statut ou raison
de l'échec) et chaque passage en ligne / hors ligne vu par NetInfo.
