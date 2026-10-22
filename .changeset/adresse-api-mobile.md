---
'@jp/mobile': patch
---

# L'adresse de l'API lue comme Expo l'attend

`baseApi` lit `EXPO_PUBLIC_API_BASE` en toutes lettres quand la lecture par
clé ne trouve rien : Expo ne remplace la variable que sous cette forme, et
l'APK partait sans adresse. En développement, l'adresse utilisée et la
raison exacte d'un échec réseau s'affichent dans le terminal d'Expo.
