/** F0.3 — récupération de compte. Spec : docs/specs/F0.3-recuperation.md */
import { describe, it } from 'vitest';

describe('F0.3 — concordance (RR-3)', () => {
  it.todo('prénom + téléphone + commande : acceptée');
  it.todo('prénom + montant seuls (score 2) : refusée');
  it.todo('score 4 sans preuve impossible par construction ; score 4 avec preuve : acceptée');
  it.todo('compte sans commande : refusée même avec prénom et téléphone');
});

describe('F0.3 — POST /identite/recuperation', () => {
  it.todo('adresse inconnue : 202, même forme, refusée à l’échéance (RR-2)');
  it.todo('la décision n’est lisible qu’après une heure (RR-4)');
  it.todo('une seule demande ouverte ; trois refus puis 30 jours fermé (RR-5)');
  it.todo('le motif ne dit pas quel point a échoué (RR-6)');
  it.todo('les points comparés sont journalisés, pas les valeurs (RR-3)');
});

describe('F0.3 — confirmation (RR-7)', () => {
  it.todo('pas de code pour une demande refusée ou en attente');
  it.todo('code juste : adresse changée, sessions coupées, session ouverte');
  it.todo('nouvelle adresse déjà prise : 409, rien ne change');
});

describe('F0.3 — gel et annulation', () => {
  it.todo('numéro mobile money figé tant qu’une demande est ouverte (RR-8)');
  it.todo('une connexion de la propriétaire annule la demande (RR-9)');
});
