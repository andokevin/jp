---
---

# F0.11 — conception : désactivation et suppression de compte

Issue #23. Spécification : `docs/specs/F0.11-suppression-compte.md`.

- **Deux gestes** : désactiver (réversible) et supprimer (30 jours pour annuler,
  puis anonymisation définitive). La suppression exige une preuve d'identité
  récente (R-C17) et la saisie de « SUPPRIMER ».
- **On vide l'identité, pas l'histoire** : la ligne `app_user` reste, sans rien
  qui désigne la personne ; commandes, écritures, factures et avis deviennent
  anonymes sans être réécrits.
- **Blocage** : une commande en cours, comme acheteuse ou comme boutique.
- **Deux blocages du mini-plan abandonnés** : le solde non retiré (il n'y a plus
  de solde retirable, DP-07) et le litige ouvert (plus personne ne l'instruit,
  DP-05 — il enfermerait pour toujours).
- **L'empreinte de pièce est conservée** : sans elle, un mineur refusé supprime
  son compte et redépose (R-V6).
