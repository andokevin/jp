/**
 * F0.2 — la preuve d'identité, sans écran
 *
 * Ce que ces tests tiennent : le compte SANS mot de passe part directement sur
 * le code *(c'est le cas courant, pas l'exception)*, une erreur ne fait pas
 * perdre la saisie, et hors ligne désactive toujours.
 */
import { describe, expect, it } from 'vitest';

import {
  canResendReverify,
  canSubmitReverify,
  initialReverifyState,
  maskEmail,
  reduceReverify,
  type ReverifyState,
} from './reverify.js';

const T0 = 1_800_000_000_000;

function avecCode(state: ReverifyState, chiffres: string): ReverifyState {
  return [...chiffres].reduce(
    (s, c, i) => reduceReverify(s, { type: 'setCodeBox', index: i, text: c }),
    state,
  );
}

describe('F0.2 — par où l’écran commence', () => {
  it('propose le mot de passe au compte qui en a un', () => {
    expect(initialReverifyState(true).step).toBe('password');
  });

  it('part sur le CODE pour un compte sans mot de passe', () => {
    // `mot_de_passe_empreinte` est nullable à dessein : un compte ouvert par
    // code ou par Google n'en a jamais choisi. Exiger un mot de passe aurait
    // mis dehors la majorité des comptes.
    expect(initialReverifyState(false).step).toBe('code');
  });

  it('efface le mot de passe saisi quand on bascule vers le code', () => {
    // Quelqu'un qui demande un code vient d'admettre qu'il ne s'en souvient
    // pas : le garder derrière l'écran serait un secret qui traîne.
    const s = reduceReverify(
      reduceReverify(initialReverifyState(true), { type: 'setPassword', value: 'secret-1' }),
      { type: 'switchToCode' },
    );
    expect(s).toMatchObject({ step: 'code', password: '' });
  });
});

describe('F0.2 — ce qui reste à l’écran après un refus', () => {
  it('garde les six chiffres quand le code est refusé', () => {
    // Même règle qu'à la connexion (US-AUTH-02 CA4). Retaper six chiffres
    // parce qu'on s'est trompé est le moment où l'on abandonne.
    const saisi = avecCode(initialReverifyState(false), '482153');
    const refuse = reduceReverify(saisi, {
      type: 'failed',
      failure: { code: 'IDENTIFIANTS_INCORRECTS', message: 'Code incorrect.' },
    });
    expect(refuse.boxes.join('')).toBe('482153');
    expect(refuse.pending).toBe(false);
  });

  it('une frappe efface le message d’erreur', () => {
    const refuse = reduceReverify(initialReverifyState(true), {
      type: 'failed',
      failure: { code: 'IDENTIFIANTS_INCORRECTS', message: 'Mot de passe incorrect.' },
    });
    expect(reduceReverify(refuse, { type: 'setPassword', value: 'a' }).failure).toBeNull();
  });

  it('hors ligne EFFACE l’erreur — les deux ensemble se contredisent', () => {
    const refuse = reduceReverify(initialReverifyState(true), {
      type: 'failed',
      failure: { code: 'IDENTIFIANTS_INCORRECTS', message: 'Mot de passe incorrect.' },
    });
    const coupe = reduceReverify(refuse, { type: 'wentOffline' });
    expect(coupe.failure).toBeNull();
    expect(coupe.offline).toBe(true);
  });
});

describe('F0.2 — quand le bouton s’allume', () => {
  it('reste éteint tant que le mot de passe est vide', () => {
    expect(canSubmitReverify(initialReverifyState(true))).toBe(false);
    const rempli = reduceReverify(initialReverifyState(true), {
      type: 'setPassword',
      value: 'abc',
    });
    expect(canSubmitReverify(rempli)).toBe(true);
  });

  it('exige les SIX chiffres, pas cinq', () => {
    expect(canSubmitReverify(avecCode(initialReverifyState(false), '48215'))).toBe(false);
    expect(canSubmitReverify(avecCode(initialReverifyState(false), '482153'))).toBe(true);
  });

  it('hors ligne désactive, même avec une saisie complète', () => {
    // La fenêtre de confiance s'ouvre côté SERVEUR : envoyer pour échouer
    // après trente secondes d'attente est pire que de ne pas envoyer.
    const complet = avecCode(initialReverifyState(false), '482153');
    expect(canSubmitReverify(reduceReverify(complet, { type: 'wentOffline' }))).toBe(false);
  });

  it('se referme une fois la preuve acceptée', () => {
    const fait = reduceReverify(avecCode(initialReverifyState(false), '482153'), {
      type: 'confirmed',
      trustedUntil: T0 + 600_000,
    });
    expect(fait.step).toBe('done');
    expect(fait.trustedUntil).toBe(T0 + 600_000);
    expect(canSubmitReverify(fait)).toBe(false);
  });
});

describe('F0.2 — le renvoi du code', () => {
  it('n’est offert qu’après la minute de débit', () => {
    const demande = reduceReverify(initialReverifyState(false), {
      type: 'codeRequested',
      expiresInS: 600,
      now: T0,
    });
    expect(canResendReverify(demande, T0 + 59_000)).toBe(false);
    expect(canResendReverify(demande, T0 + 60_000)).toBe(true);
  });

  it('un nouveau code repart de six cases vides', () => {
    // Garder les chiffres de l'ancien ferait échouer la vérification sans que
    // ça se voie.
    const saisi = avecCode(initialReverifyState(false), '482153');
    const renvoye = reduceReverify(saisi, { type: 'codeRequested', expiresInS: 600, now: T0 });
    expect(renvoye.boxes.join('')).toBe('');
  });
});

describe('F0.2 — l’adresse masquée', () => {
  it('ne montre que la première et la dernière lettre', () => {
    // L'écran s'ouvre souvent en public — au stand, dans un taxi-be. Ce n'est
    // pas une mesure de sécurité, c'est de la discrétion.
    expect(maskEmail('hanta@exemple.mg')).toBe('h***a@exemple.mg');
  });

  it('n’invente pas d’étoiles sur une adresse trop courte', () => {
    expect(maskEmail('ab@exemple.mg')).toBe('ab@exemple.mg');
  });

  it('laisse tel quel ce qui n’est pas une adresse', () => {
    expect(maskEmail('pas-une-adresse')).toBe('pas-une-adresse');
  });
});
