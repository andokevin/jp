/**
 * F0.1 — les règles du parcours, prouvées sans écran
 *
 * Ce qui est vérifié ici n'est pas « le composant s'affiche » mais les règles
 * que la maquette et EP00 imposent, et qu'un rendu ne prouverait pas : la
 * distribution d'un code collé, la conservation de ce qui a été tapé, et la
 * préséance du hors ligne sur l'erreur.
 *
 * Ces tests ont vécu dans `apps/web`. Ils suivent le code : la machine à états
 * n'appartient plus au web, et le mobile héritera de ces garanties sans qu'on
 * ait à les réécrire — c'est tout l'intérêt de la manœuvre.
 */
import { describe, expect, it } from 'vitest';

import { emptyBoxes, digitsOf, assembledCode, nextBox, setBox } from './otp-boxes.js';
import {
  initialState,
  canSubmit,
  canResend,
  isRateLimited,
  NO_CODE_HELP_FROM,
  remainingWait,
  reduce,
  shouldAutoVerify,
  showNoCodeHelp,
  type FlowState,
} from './flow.js';
import { waitLabel } from './labels.js';

const SESSION_NOUVELLE = {
  token: 'sess_9f2c',
  expiresAt: 1_800_000_000_000,
  user: {
    id: '0b8f4c1e-7c3a-4b1d-9f61-2a5e8c7d0a11',
    email: 'hanta.r@gmail.com',
    firstName: null,
    hasPassword: false,
    isNew: true,
  },
};

describe('F0.1 — les six cases du code', () => {
  it('COLLE six chiffres dans la première case et remplit les six', () => {
    // L'affordance proprement web : sur un ordinateur, le code se copie depuis
    // la boîte mail. Sans distribution, la personne colle, voit un seul
    // chiffre, et retape tout à la main.
    expect(assembledCode(setBox(emptyBoxes(), 0, '482153'))).toBe('482153');
  });

  it('accepte un collage sale — espaces, préfixe, retour à la ligne', () => {
    expect(digitsOf('Code : 482 153\n')).toBe('482153');
    expect(assembledCode(setBox(emptyBoxes(), 0, 'Code : 482 153\n'))).toBe('482153');
  });

  it('ne déborde jamais au-delà de six chiffres', () => {
    expect(digitsOf('4821534821')).toBe('482153');
    // Collé sur l'avant-dernière case, il ne reste que deux places : les
    // chiffres en trop sont abandonnés, pas repliés sur le début.
    expect(assembledCode(setBox(emptyBoxes(), 4, '482153'))).toBe('48');
  });

  it('avance le curseur d’une case à la frappe, jusqu’à la dernière au collage', () => {
    expect(nextBox(0, '4')).toBe(1);
    expect(nextBox(0, '482153')).toBe(5);
    expect(nextBox(5, '3')).toBe(5);
  });
});

describe('F0.1 — ce qui a été tapé n’est jamais perdu', () => {
  const avecCode = (): FlowState => {
    let e = reduce(initialState(), { type: 'setEmail', value: 'hanta.r@gmail.com' });
    e = reduce(e, { type: 'codeRequested', expiresInS: 600, now: 0 });
    return reduce(e, { type: 'setCodeBox', index: 0, text: '482153' });
  };

  it('GARDE les six chiffres après un code refusé (US-AUTH-02 CA4)', () => {
    const apres = reduce(avecCode(), {
      type: 'failed',
      failure: { code: 'OTP_INVALIDE', message: 'Diso ny kaody. Andramo indray.' },
    });
    expect(assembledCode(apres.boxes)).toBe('482153');
    expect(apres.pending).toBe(false);
  });

  it('GARDE les six chiffres quand le réseau tombe', () => {
    const apres = reduce(avecCode(), { type: 'wentOffline' });
    expect(assembledCode(apres.boxes)).toBe('482153');
  });

  it('GARDE l’adresse quand on revient la corriger', () => {
    // « Modifier » sert à réparer une faute de frappe. Vider le champ
    // obligerait à tout retaper pour un caractère.
    const apres = reduce(avecCode(), { type: 'changeEmail' });
    expect(apres.email).toBe('hanta.r@gmail.com');
    expect(apres.step).toBe('email');
    expect(assembledCode(apres.boxes)).toBe('');
  });
});

describe('F0.1 — hors ligne passe AVANT erreur', () => {
  it('une coupure efface le message d’erreur du serveur', () => {
    // Les deux affichés ensemble se contredisent : « code incorrect » accuse
    // la personne d'une faute alors que la requête n'est jamais partie.
    let e = reduce(initialState(), {
      type: 'failed',
      failure: { code: 'OTP_INVALIDE', message: 'Code incorrect. Réessayez.' },
    });
    e = reduce(e, { type: 'wentOffline' });
    expect(e.offline).toBe(true);
    expect(e.failure).toBeNull();
  });

  it('DÉSACTIVE le bouton hors ligne, même avec une saisie valide', () => {
    let e = reduce(initialState(), { type: 'setEmail', value: 'hanta.r@gmail.com' });
    expect(canSubmit(e)).toBe(true);
    e = reduce(e, { type: 'wentOffline' });
    expect(canSubmit(e)).toBe(false);
    // …et la valeur reste visible : c'est ce que l'état « hors ligne » exige.
    expect(e.email).toBe('hanta.r@gmail.com');
  });
});

describe('F0.1 — le renvoi de code', () => {
  it('reste fermé une minute, puis s’ouvre', () => {
    // Le serveur n'accepte qu'un code par minute : proposer le renvoi plus tôt
    // ne produirait qu'un 429 et une explication à donner.
    const e = reduce(initialState(), { type: 'codeRequested', expiresInS: 600, now: 0 });
    expect(canResend(e, 59_000)).toBe(false);
    expect(canResend(e, 60_000)).toBe(true);
  });

  it('remet six cases vides — sinon l’ancien code ferait échouer le nouveau', () => {
    let e = reduce(initialState(), { type: 'codeRequested', expiresInS: 600, now: 0 });
    e = reduce(e, { type: 'setCodeBox', index: 0, text: '111111' });
    e = reduce(e, { type: 'codeRequested', expiresInS: 600, now: 90_000 });
    expect(assembledCode(e.boxes)).toBe('');
  });
});

describe('F0.1 — shouldAutoVerify : le prédicat de l’auto-verify au sixième chiffre', () => {
  /** État de départ : étape code, six chiffres posés, rien en cours, en ligne. */
  function codeComplet(): FlowState {
    // On arrive à l'étape code par la seule voie légitime : le réducteur.
    // Reconstruire un state à la main figerait la forme interne du state
    // et ferait tomber ce test au premier changement de shape.
    let s = initialState();
    s = reduce(s, { type: 'setEmail', value: 'hanta.r@gmail.com' });
    s = reduce(s, { type: 'submitStarted' });
    s = reduce(s, { type: 'codeRequested', expiresInS: 600, now: 0 });
    // On pose le code entier dans la première case — la fonction distribue.
    s = reduce(s, { type: 'setCodeBox', index: 0, text: '482153' });
    return s;
  }

  it('true quand tout est réuni : étape code, six chiffres, en ligne, rien en cours', () => {
    expect(shouldAutoVerify(codeComplet())).toBe(true);
  });

  it('false quand on n’est pas à l’étape code — l’écran email ne doit rien déclencher', () => {
    // initialState() ouvre à l'étape email ; les cases sont vides mais peu
    // importe, c'est l'étape qui interdit avant même de regarder le code.
    expect(shouldAutoVerify(initialState())).toBe(false);
  });

  it('false quand un appel est déjà en cours — ne pas rejouer par-dessus soi-même', () => {
    const s = reduce(codeComplet(), { type: 'submitStarted' });
    expect(s.pending).toBe(true);
    expect(shouldAutoVerify(s)).toBe(false);
  });

  it('false quand hors ligne — le bandeau doit s’afficher, pas un appel qui va échouer', () => {
    const s = reduce(codeComplet(), { type: 'wentOffline' });
    expect(s.offline).toBe(true);
    expect(shouldAutoVerify(s)).toBe(false);
  });

  it('false quand le code n’est pas encore complet — pas d’appel pour rien', () => {
    let s = initialState();
    s = reduce(s, { type: 'setEmail', value: 'hanta.r@gmail.com' });
    s = reduce(s, { type: 'submitStarted' });
    s = reduce(s, { type: 'codeRequested', expiresInS: 600, now: 0 });
    // On ne pose que cinq chiffres — la sixième case reste vide.
    s = reduce(s, { type: 'setCodeBox', index: 0, text: '48215' });
    expect(shouldAutoVerify(s)).toBe(false);
  });
});

describe('F0.1 — l’écran prénom ne s’ouvre que pour un compte sans prénom', () => {
  it('un compte tout juste créé passe par le prénom', () => {
    const e = reduce(initialState(), { type: 'sessionOpened', session: SESSION_NOUVELLE });
    expect(e.step).toBe('firstName');
  });

  it('un retour d’une personne déjà connue va droit au but', () => {
    const connue = {
      ...SESSION_NOUVELLE,
      user: { ...SESSION_NOUVELLE.user, firstName: 'Hanta', isNew: false },
    };
    const e = reduce(initialState(), { type: 'sessionOpened', session: connue });
    expect(e.step).toBe('done');
  });
});

describe('F0.1 — le prénom complète la session, il ne la rouvre pas', () => {
  const SESSION = {
    token: 'sess_9f2c',
    expiresAt: 1_800_000_000_000,
    user: {
      id: '0b8f4c1e-7c3a-4b1d-9f61-2a5e8c7d0a11',
      email: 'hanta.r@gmail.com',
      firstName: null,
      hasPassword: false,
      isNew: true,
    },
  };

  it('recopie le prénom DANS la session et termine le parcours', () => {
    // Sans cette recopie, `onSession` annoncerait un compte sans prénom que
    // l'on vient justement de nommer — et l'écran suivant le redemanderait.
    const ouverte = reduce(initialState(), { type: 'sessionOpened', session: SESSION });
    expect(ouverte.step).toBe('firstName');

    const nomme = reduce(ouverte, { type: 'profileUpdated', firstName: 'Hanta' });
    expect(nomme.step).toBe('done');
    expect(nomme.session?.user.firstName).toBe('Hanta');
    expect(nomme.pending).toBe(false);
  });

  it('un compte qui a déjà un prénom ne passe pas par cet écran', () => {
    // Le redemander à chaque connexion serait un péage sur le retour.
    const connue = reduce(initialState(), {
      type: 'sessionOpened',
      session: { ...SESSION, user: { ...SESSION.user, firstName: 'Hanta', isNew: false } },
    });
    expect(connue.step).toBe('done');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// F0.14 — débit, décompte, aide après deux renvois
// ─────────────────────────────────────────────────────────────────────────────

describe('F0.14 — le décompte et le refus de débit', () => {
  const T = 1_800_000_000_000;
  const avecAdresse = reduce(initialState(), { type: 'setEmail', value: 'hanta@jp.mg' });
  const refus = {
    code: 'OTP_DEBIT_DEPASSE',
    message: 'Trop de demandes. Réessayez dans 4 min.',
    retryAfterS: 240,
  };

  it('un 429 pose l’échéance, bloque l’envoi et le renvoi, puis les rend', () => {
    const s = reduce({ ...avecAdresse, pending: true }, { type: 'failed', failure: refus, now: T });
    expect(s.rateLimitedUntil).toBe(T + 240_000);
    expect(isRateLimited(s, T + 239_999)).toBe(true);
    expect(canSubmit(s, T + 1000)).toBe(false);
    expect(canSubmit(s, T + 240_000)).toBe(true);
    expect(canResend(s, T + 240_000)).toBe(true);
  });

  it('une échéance rangée sur l’appareil bloque sans appel au serveur', () => {
    const s = reduce({ ...avecAdresse, pending: true }, { type: 'rateLimited', until: T + 30_000 });
    expect(remainingWait(s, T)).toBe(30_000);
    expect(remainingWait(s, T + 30_000)).toBeNull();
    expect(canSubmit(s, T)).toBe(false);
    expect(s.pending).toBe(false);
  });

  it('une AUTRE adresse lève le décompte ; la même, non', () => {
    const s = reduce(avecAdresse, { type: 'rateLimited', until: T + 30_000 });
    expect(reduce(s, { type: 'setEmail', value: 'Hanta@jp.mg ' }).rateLimitedUntil).toBe(
      T + 30_000,
    );
    expect(reduce(s, { type: 'setEmail', value: 'rivo@jp.mg' }).rateLimitedUntil).toBeNull();
  });

  it('RD-7 — l’aide paraît au troisième envoi, pas avant', () => {
    let s = avecAdresse;
    for (let i = 1; i <= 3; i += 1) {
      s = reduce(s, { type: 'codeRequested', expiresInS: 600, now: T + i * 61_000 });
      expect(showNoCodeHelp(s)).toBe(i >= NO_CODE_HELP_FROM);
    }
  });

  it('un refus sans Retry-After reste une erreur ordinaire', () => {
    const s = reduce(avecAdresse, {
      type: 'failed',
      failure: { code: 'OTP_INVALIDE', message: 'Code incorrect' },
      now: T,
    });
    expect(s.rateLimitedUntil).toBeNull();
  });
});

describe('F0.14 — waitLabel', () => {
  it.each([
    [0, '0:00'],
    [24_000, '0:24'],
    [59_001, '1 min'],
    [240_000, '4 min'],
    [5_400_000, '1 h 30'],
  ])('%i ms → %s', (ms, lu) => {
    expect(waitLabel(ms)).toBe(lu);
  });
});
