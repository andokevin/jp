/**
 * F0.2 — « Appareils connectés », sans écran
 *
 * Le test qui porte ce fichier est celui de **l'action qui survit au 403** :
 * c'est le point où l'enchaînement écrit à la main perd ce qu'on voulait
 * faire, et où la personne doit tout recommencer après avoir tapé son mot de
 * passe.
 */
import { describe, expect, it } from 'vitest';

import {
  cheminRevocation,
  initialDevicesState,
  libelleDerniereActivite,
  peutToutDeconnecter,
  reduceDevices,
  sansLesRevoquees,
  type ActionAppareil,
  type Session,
} from './appareils.js';
import { LABELS, revokedLabel } from './labels.js';

const T0 = 1_800_000_000_000;
const MINUTE = 60_000;
const HEURE = 60 * MINUTE;
const JOUR = 24 * HEURE;

function session(p: Partial<Session> & { id: string }): Session {
  return {
    appareil: 'Tecno Spark 8',
    courante: false,
    derniereActivite: T0 - JOUR,
    creeLe: T0 - 30 * JOUR,
    expireLe: T0 + 60 * JOUR,
    ...p,
  };
}

const COURANTE = session({ id: 'a', courante: true, derniereActivite: null });
const AUTRE = session({ id: 'b', appareil: 'Samsung Galaxy A04' });
const TROISIEME = session({ id: 'c', appareil: 'Navigateur Chrome' });

const COUPER_UNE: ActionAppareil = { type: 'un', id: 'b', appareil: 'Samsung Galaxy A04' };
const COUPER_TOUT: ActionAppareil = { type: 'tous', nombre: 2 };

const CHARGE = reduceDevices(initialDevicesState(), {
  type: 'loaded',
  sessions: [COURANTE, AUTRE, TROISIEME],
});

describe('F0.2 — l’action survit au refus', () => {
  it('passe de la confirmation à l’attente de preuve sans être perdue', () => {
    // Le 403 arrive alors que le dialogue est DÉJÀ refermé : sans un
    // emplacement dédié, plus personne ne sait ce qu'on voulait couper.
    const demande = reduceDevices(CHARGE, { type: 'askConfirm', action: COUPER_UNE });
    const envoye = reduceDevices(demande, { type: 'revokeStarted', action: COUPER_UNE });
    expect(envoye.confirmation).toBeNull();
    expect(envoye.enCours).toEqual(COUPER_UNE);

    const refus = reduceDevices(envoye, { type: 'proofRequired' });
    expect(refus.proof).toEqual(COUPER_UNE);
    expect(refus.working).toBe(false);
  });

  it('rend l’action au rejeu une fois la preuve faite', () => {
    const attente = reduceDevices(
      reduceDevices(CHARGE, { type: 'revokeStarted', action: COUPER_TOUT }),
      { type: 'proofRequired' },
    );
    const rejeu = reduceDevices(attente, { type: 'proofDone' });
    expect(rejeu.enCours).toEqual(COUPER_TOUT);
    expect(rejeu.proof).toBeNull();
    expect(rejeu.working).toBe(true);
  });

  it('abandonne l’action si la preuve est annulée', () => {
    const attente = reduceDevices(
      reduceDevices(CHARGE, { type: 'revokeStarted', action: COUPER_UNE }),
      { type: 'proofRequired' },
    );
    const abandon = reduceDevices(attente, { type: 'proofCancelled' });
    expect(abandon.proof).toBeNull();
    expect(abandon.enCours).toBeNull();
  });

  it('abandonne l’action sur une erreur métier — la rejouer ne la réparerait pas', () => {
    const envoye = reduceDevices(CHARGE, { type: 'revokeStarted', action: COUPER_UNE });
    const echec = reduceDevices(envoye, {
      type: 'failed',
      failure: { code: 'INTROUVABLE', message: 'Introuvable.' },
    });
    expect(echec.enCours).toBeNull();
    expect(echec.working).toBe(false);
  });
});

describe('F0.2 — ce que la liste devient après une coupure', () => {
  it('retire la rangée coupée, tout de suite, sans recharger', () => {
    // Le serveur vient de confirmer : un aller-retour de plus sur un réseau
    // lent laisserait à l'écran un appareil qu'on vient de couper.
    const apres = reduceDevices(CHARGE, { type: 'revoked', action: COUPER_UNE, nombre: 1 });
    expect(apres.sessions?.map((s) => s.id)).toEqual(['a', 'c']);
    expect(apres.revoked).toBe(1);
  });

  it('« tout déconnecter » ÉPARGNE l’appareil courant — RG-8', () => {
    const apres = reduceDevices(CHARGE, { type: 'revoked', action: COUPER_TOUT, nombre: 2 });
    expect(apres.sessions).toEqual([COURANTE]);
  });

  it('la même règle, isolée', () => {
    expect(sansLesRevoquees([COURANTE, AUTRE], COUPER_UNE)).toEqual([COURANTE]);
    expect(sansLesRevoquees([COURANTE, AUTRE, TROISIEME], COUPER_TOUT)).toEqual([COURANTE]);
  });

  it('cache le bouton global quand il ne reste que cet appareil', () => {
    // L'afficher inactif serait pire qu'inutile : il suggérerait qu'il y a
    // quelque chose à couper.
    expect(peutToutDeconnecter([COURANTE, AUTRE])).toBe(true);
    expect(peutToutDeconnecter([COURANTE])).toBe(false);
    expect(peutToutDeconnecter(null)).toBe(false);
  });
});

describe('F0.2 — hors ligne garde ce qu’on avait', () => {
  it('conserve la liste reçue et n’affiche pas d’erreur', () => {
    const coupe = reduceDevices(CHARGE, { type: 'wentOffline' });
    expect(coupe.sessions).toHaveLength(3);
    expect(coupe.failure).toBeNull();
    expect(coupe.offline).toBe(true);
  });

  it('distingue « jamais chargé » d’une liste vide', () => {
    // `null` mène au squelette de chargement ; une liste vide mènerait à un
    // écran qui prétend qu'aucun appareil n'est connecté — impossible, il y a
    // toujours au moins celui qu'on tient.
    expect(initialDevicesState().sessions).toBeNull();
  });
});

describe('F0.2 — les chemins et les mots', () => {
  it('écrit le chemin de chaque action à un seul endroit', () => {
    expect(cheminRevocation(COUPER_UNE)).toBe('/identite/sessions/b');
    expect(cheminRevocation(COUPER_TOUT)).toBe('/identite/sessions');
  });

  it('accorde la bannière verte sans règle de pluriel', () => {
    expect(revokedLabel(LABELS.fr, 1)).toBe('1 appareil déconnecté');
    expect(revokedLabel(LABELS.fr, 3)).toBe('3 appareils déconnectés');
  });
});

describe('F0.2 — la dernière activité, à quinze minutes près', () => {
  const t = LABELS.fr;

  it('dit « actif maintenant » de l’appareil qu’on tient en main', () => {
    expect(libelleDerniereActivite(COURANTE, t, T0)).toBe('Actif maintenant');
  });

  it('ne descend jamais sous « quelques minutes »', () => {
    // `derniere_utilisation_le` n'est écrite qu'à la rotation : afficher
    // « il y a 12 secondes » serait une précision inventée.
    const recente = session({ id: 'd', derniereActivite: T0 - 30_000 });
    expect(libelleDerniereActivite(recente, t, T0)).toBe('Actif il y a quelques minutes');
  });

  it('compte en heures, puis en jours, puis renonce', () => {
    expect(libelleDerniereActivite(session({ id: 'e', derniereActivite: T0 - 3 * HEURE }), t, T0)).toBe(
      'Il y a 3 h',
    );
    expect(libelleDerniereActivite(session({ id: 'f', derniereActivite: T0 - 3 * JOUR }), t, T0)).toBe(
      'Il y a 3 jours',
    );
    expect(libelleDerniereActivite(session({ id: 'g', derniereActivite: T0 - 90 * JOUR }), t, T0)).toBe(
      'Il y a plus d’un mois',
    );
  });

  it('une session jamais rafraîchie est « ouverte récemment », pas « jamais »', () => {
    // C'est l'état de TOUTE session pendant son premier quart d'heure.
    const neuve = session({ id: 'h', derniereActivite: null });
    expect(libelleDerniereActivite(neuve, t, T0)).toBe('Ouvert récemment');
  });
});
