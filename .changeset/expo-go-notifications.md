---
'@jp/mobile': patch
---

# L'appli démarre dans Expo Go

`expo-notifications` n'est plus importé au démarrage : il est chargé à la
demande, et jamais dans Expo Go, qui n'embarque plus son module natif sur
Android depuis le SDK 53. L'appli plantait au chargement de `_layout.tsx`.
