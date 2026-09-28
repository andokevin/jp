/** F0.14 — débit OTP, fenêtre glissante, anti-énumération. Spec : docs/specs/F0.14-debit-otp.md */
import { describe, it } from 'vitest';

describe('F0.14 — le limiteur (D1, D3)', () => {
  it.todo('2 demandes en 30 s : la seconde refusée, attente de 30 s');
  it.todo('6 demandes en 1 h : refus ; après la fenêtre, de nouveau autorisé');
  it.todo('une demande refusée ne consomme aucun quota (RD-2)');
  it.todo('le premier refus rendu est le plus large (IP → jour → heure → minute)');
  it.todo('magasin Redis : même comportement, partagé entre deux limiteurs');
});

describe('F0.14 — POST /identite/otp/emettre', () => {
  it.todo('429 OTP_DEBIT_DEPASSE avec Retry-After et un délai lisible (RD-3)');
  it.todo('51 demandes depuis une IP en 10 min : refus par IP');
  it.todo('5 codes faux invalident le code ; un nouveau code fonctionne');
  it.todo('écart de temps adresse connue / inconnue sous le seuil, sur 100 appels (RD-4)');
  it.todo('la demande sans objet écrit une ligne née consommée (RD-4)');
  it.todo('aucune adresse en clair dans les journaux ni les clés (RD-5)');
  it.todo('les plafonds suivent setting, avec repli sur le contrat (D4)');
});
