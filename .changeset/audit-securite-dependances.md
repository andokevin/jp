---
---

# Sécurité : l'audit des dépendances de production repasse au vert

`pnpm audit --prod --audit-level=high` échouait sur `master`, et
`pnpm install --frozen-lockfile` aussi : le lockfile ne suivait plus les
`overrides` de `package.json`.

- **`fastify` 5.12.1 → 5.12.5.** Lève quatre avis, dont un contournement
  d'authentification par URL malformée (GHSA-p68q-wchp-6fh7) et un
  contournement de validation d'en-têtes. C'est le serveur de l'API : ces avis
  touchent le produit déployé.
- **Override `brace-expansion@5` → `^5.0.11`.** Lève deux dénis de service par
  récursion. L'override reste dans la majeure 5, pour qu'une montée
  silencieuse ne casse pas `minimatch`.
- **Deux avis ignorés, faute de version corrigée** (`Patched versions:
  <0.0.0`) : `node-forge` (via `expo`) et `braces` (via `metro`). Ce sont des
  outils de construction mobile, absents du runtime de l'API. La justification
  est écrite dans `ci.yml`, à côté des trois avis déjà ignorés.
