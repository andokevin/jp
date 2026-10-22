---
---

# Audit de sécurité — trois avis transitifs d'Expo et React Native

`pnpm.overrides` force `shell-quote` ≥ 1.11.0 (GHSA-pqg4-j6r4-53mv,
critique), `compression` ≥ 1.8.2 (GHSA-vc2v-76pw-4v95) et `source-map-js`
≥ 1.2.2 (GHSA-68fv-2mgg-jv7q). Trois montées de correctif, toutes
transitives (outillage Expo, React Native DevTools) : rien ne change dans le
code.
