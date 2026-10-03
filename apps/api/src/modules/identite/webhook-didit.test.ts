/**
 * F0.6 — le webhook Didit, sans serveur (spec technique §5, plan de test §12)
 *
 * `recevoirWebhook` est pur : on lui donne les octets bruts, les en-têtes, le
 * secret, l'environnement attendu et l'heure (`maintenantS`, JAMAIS
 * `Date.now()`), il rend l'issue HTTP. Chaque test forge donc un message
 * comme Didit le signerait, puis l'abîme d'une seule façon.
 *
 * L'ordre éprouvé est celui de §5.1 : fraîcheur, puis signature, PUIS
 * seulement l'analyse du corps — un corps non signé n'est jamais lu.
 */
import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  FENETRE_S,
  jsonCanonique,
  recevoirWebhook,
  verifierSignature,
  type Entetes,
} from './webhook-didit.js';

const SECRET = 'secret-webhook-de-test';
const MAINTENANT_S = 1_790_000_000;

const hmacHex = (donnees: string | Buffer, secret = SECRET) =>
  createHmac('sha256', secret).update(donnees).digest('hex');

/**
 * Un corps volontairement NON canonique (clés non triées, espaces, accent) :
 * les octets bruts et le JSON resérialisé diffèrent, ce qui sépare les deux
 * signatures.
 */
function corps(p: Record<string, unknown> = {}): Buffer {
  const env = {
    webhook_type: 'status.updated',
    session_id: 'sess-123',
    event_id: 'evt-1',
    environment: 'live',
    status: 'Approved',
    decision: { nom: 'Rakoto Andréa' },
    ...p,
  };
  return Buffer.from(JSON.stringify(env, null, 2), 'utf8');
}

function signes(brut: Buffer, p: { horodatage?: number; autres?: Entetes } = {}): Entetes {
  return {
    'x-timestamp': String(p.horodatage ?? MAINTENANT_S),
    'x-signature': hmacHex(brut),
    ...p.autres,
  };
}

function recevoir(brut: Buffer, entetes: Entetes, environnement: 'live' | 'sandbox' = 'live') {
  return recevoirWebhook({
    brut,
    entetes,
    secret: SECRET,
    environnement,
    maintenantS: MAINTENANT_S,
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// Authenticité
// ═══════════════════════════════════════════════════════════════════════════

describe('la signature X-Signature (octets bruts)', () => {
  it('corps intact + HMAC valide → 200 empiler, avec session et event_id', () => {
    const brut = corps();
    expect(recevoir(brut, signes(brut))).toEqual({
      code: 200,
      effet: 'empiler',
      sessionId: 'sess-123',
      eventId: 'evt-1',
    });
  });

  it('sans event_id → empiler avec eventId null', () => {
    const brut = corps({ event_id: undefined });
    expect(recevoir(brut, signes(brut))).toMatchObject({
      code: 200,
      effet: 'empiler',
      eventId: null,
    });
  });

  it('un seul octet modifié après signature → 401 signature', () => {
    const brut = corps();
    const entetes = signes(brut);
    const abime = Buffer.from(brut);
    abime[abime.length - 2] = abime[abime.length - 2]! ^ 0x01;
    expect(recevoir(abime, entetes)).toEqual({ code: 401, raison: 'signature' });
  });

  it('signé avec un autre secret → 401 signature', () => {
    const brut = corps();
    expect(
      recevoir(brut, {
        'x-timestamp': String(MAINTENANT_S),
        'x-signature': hmacHex(brut, 'autre'),
      }),
    ).toEqual({ code: 401, raison: 'signature' });
  });

  it('la signature hexadécimale est acceptée en majuscules', () => {
    const brut = corps();
    const entetes = { ...signes(brut), 'x-signature': hmacHex(brut).toUpperCase() };
    expect(recevoir(brut, entetes)).toMatchObject({ code: 200, effet: 'empiler' });
  });

  it('en-tête répété (tableau) → le premier est lu', () => {
    const brut = corps();
    const entetes = { ...signes(brut), 'x-signature': [hmacHex(brut), 'deadbeef'] };
    expect(recevoir(brut, entetes)).toMatchObject({ code: 200, effet: 'empiler' });
  });

  it('signature d’une longueur différente → 401, SANS exception (timingSafeEqual lèverait)', () => {
    const brut = corps();
    for (const sig of [hmacHex(brut).slice(0, 62), `${hmacHex(brut)}00`, 'ab']) {
      const entetes = { ...signes(brut), 'x-signature': sig };
      expect(() => recevoir(brut, entetes)).not.toThrow();
      expect(recevoir(brut, entetes)).toEqual({ code: 401, raison: 'signature' });
    }
  });

  it('signature non hexadécimale → 401 signature', () => {
    const brut = corps();
    const sig = `${hmacHex(brut).slice(0, 63)}z`;
    expect(recevoir(brut, { ...signes(brut), 'x-signature': sig })).toEqual({
      code: 401,
      raison: 'signature',
    });
    expect(recevoir(brut, { ...signes(brut), 'x-signature': '' })).toEqual({
      code: 401,
      raison: 'signature',
    });
  });

  it('HMAC valide suivi de caractères non hexadécimaux → 401 (le filtre, pas la longueur, le rejette)', () => {
    const brut = corps();
    // `Buffer.from(…, 'hex')` s'ARRÊTE au premier caractère invalide : sans le
    // filtre `^[0-9a-f]+$`, ces 32 octets égaleraient le HMAC attendu.
    for (const suffixe of ['zz', '-x', ' ', 'g0']) {
      const sig = `${hmacHex(brut)}${suffixe}`;
      expect(Buffer.from(sig, 'hex').equals(Buffer.from(hmacHex(brut), 'hex'))).toBe(true);
      expect(recevoir(brut, { ...signes(brut), 'x-signature': sig })).toEqual({
        code: 401,
        raison: 'signature',
      });
    }
  });

  it('aucune signature → 401 signature', () => {
    const brut = corps();
    expect(recevoir(brut, { 'x-timestamp': String(MAINTENANT_S) })).toEqual({
      code: 401,
      raison: 'signature',
    });
  });
});

describe('la fraîcheur X-Timestamp (fenêtre de 300 s)', () => {
  it('la fenêtre vaut 300 s', () => {
    expect(FENETRE_S).toBe(300);
  });

  it.each([MAINTENANT_S - 301, MAINTENANT_S + 301])(
    'horodatage %i (±301 s) → 401 horodatage',
    (h) => {
      const brut = corps();
      expect(recevoir(brut, signes(brut, { horodatage: h }))).toEqual({
        code: 401,
        raison: 'horodatage',
      });
    },
  );

  it.each([MAINTENANT_S - 299, MAINTENANT_S - 300, MAINTENANT_S + 299])(
    'horodatage %i → accepté',
    (h) => {
      const brut = corps();
      expect(recevoir(brut, signes(brut, { horodatage: h }))).toMatchObject({
        code: 200,
        effet: 'empiler',
      });
    },
  );

  it('horodatage absent ou non numérique → 401 horodatage, même avec une signature valide', () => {
    const brut = corps();
    const { 'x-timestamp': _omis, ...sansHorodatage } = signes(brut);
    expect(recevoir(brut, sansHorodatage)).toEqual({ code: 401, raison: 'horodatage' });
    expect(recevoir(brut, { ...signes(brut), 'x-timestamp': 'hier' })).toEqual({
      code: 401,
      raison: 'horodatage',
    });
  });

  it('la fraîcheur est jugée AVANT la signature', () => {
    const brut = corps();
    expect(
      recevoir(brut, { 'x-timestamp': String(MAINTENANT_S - 1000), 'x-signature': 'ab' }),
    ).toEqual({
      code: 401,
      raison: 'horodatage',
    });
  });
});

describe('le secours X-Signature-V2 et X-Signature-Simple', () => {
  it('X-Signature absent mais V2 valide (HMAC du JSON canonique) → accepté', () => {
    const brut = corps();
    const v2 = hmacHex(jsonCanonique(JSON.parse(brut.toString('utf8'))));
    // Garde-fou : le corps de test n'est PAS canonique, la V2 ≠ HMAC des octets.
    expect(v2).not.toBe(hmacHex(brut));
    expect(
      recevoir(brut, { 'x-timestamp': String(MAINTENANT_S), 'x-signature-v2': v2 }),
    ).toMatchObject({
      code: 200,
      effet: 'empiler',
      sessionId: 'sess-123',
    });
  });

  it('X-Signature fausse mais V2 valide → accepté (V2 est tentée ensuite)', () => {
    const brut = corps();
    const v2 = hmacHex(jsonCanonique(JSON.parse(brut.toString('utf8'))));
    expect(
      recevoir(brut, { ...signes(brut), 'x-signature': '00'.repeat(32), 'x-signature-v2': v2 }),
    ).toMatchObject({
      code: 200,
    });
  });

  it('V2 calculée sur les octets bruts (et non le JSON canonique) → 401', () => {
    const brut = corps();
    expect(
      recevoir(brut, { 'x-timestamp': String(MAINTENANT_S), 'x-signature-v2': hmacHex(brut) }),
    ).toEqual({
      code: 401,
      raison: 'signature',
    });
  });

  it('seul X-Signature-Simple, même « valide » → 401 (elle ne couvre pas le corps)', () => {
    const brut = corps();
    const entetes = {
      'x-timestamp': String(MAINTENANT_S),
      // Toutes les formes plausibles d'une « simple » : aucune ne doit suffire.
      'x-signature-simple': hmacHex(`${MAINTENANT_S}:sess-123:Approved:status.updated`),
    };
    expect(recevoir(brut, entetes)).toEqual({ code: 401, raison: 'signature' });
    expect(recevoir(brut, { ...entetes, 'x-signature-simple': hmacHex(brut) })).toEqual({
      code: 401,
      raison: 'signature',
    });
  });

  it('V2 présente sur un corps non JSON → 401 signature, sans exception', () => {
    const brut = Buffer.from('pas du json', 'utf8');
    const entetes = { 'x-timestamp': String(MAINTENANT_S), 'x-signature-v2': 'ab'.repeat(32) };
    expect(() => verifierSignature(brut, entetes, SECRET, MAINTENANT_S)).not.toThrow();
    expect(recevoir(brut, entetes)).toEqual({ code: 401, raison: 'signature' });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// L'enveloppe — lue seulement une fois authentifiée
// ═══════════════════════════════════════════════════════════════════════════

describe('l’enveloppe', () => {
  it('environment sandbox reçu alors que la config est live → 401 environnement', () => {
    const brut = corps({ environment: 'sandbox' });
    expect(recevoir(brut, signes(brut), 'live')).toEqual({ code: 401, raison: 'environnement' });
  });

  it('environment live reçu alors que la config est sandbox → 401 environnement', () => {
    const brut = corps({ environment: 'live' });
    expect(recevoir(brut, signes(brut), 'sandbox')).toEqual({ code: 401, raison: 'environnement' });
  });

  it('environment absent → pas de rejet d’environnement', () => {
    const brut = corps({ environment: undefined });
    expect(recevoir(brut, signes(brut))).toMatchObject({ code: 200, effet: 'empiler' });
  });

  it('webhook_type inconnu → 200 ignore (sans effet), le type en guise de raison', () => {
    const brut = corps({ webhook_type: 'data.updated' });
    expect(recevoir(brut, signes(brut))).toEqual({
      code: 200,
      effet: 'ignore',
      pourquoi: 'data.updated',
    });
  });

  it('corps signé mais JSON illisible → 400', () => {
    const brut = Buffer.from('{"webhook_type": "status.updated",', 'utf8');
    expect(recevoir(brut, signes(brut))).toEqual({ code: 400 });
  });

  it('corps illisible NON signé → 401, jamais 400 (on ne lit pas un corps non authentifié)', () => {
    const brut = Buffer.from('{pas du json', 'utf8');
    expect(
      recevoir(brut, { 'x-timestamp': String(MAINTENANT_S), 'x-signature': '00'.repeat(32) }),
    ).toEqual({
      code: 401,
      raison: 'signature',
    });
  });

  it('JSON signé sans webhook_type → 400', () => {
    const brut = Buffer.from(JSON.stringify({ session_id: 'sess-123' }), 'utf8');
    expect(recevoir(brut, signes(brut))).toEqual({ code: 400 });
  });

  it('status.updated sans session_id → 400', () => {
    const brut = corps({ session_id: undefined });
    expect(recevoir(brut, signes(brut))).toEqual({ code: 400 });
  });

  it('X-Didit-Test-Webhook: true en live → 200 ignore « essai »', () => {
    const brut = corps();
    expect(
      recevoir(brut, signes(brut, { autres: { 'x-didit-test-webhook': 'true' } }), 'live'),
    ).toEqual({
      code: 200,
      effet: 'ignore',
      pourquoi: 'essai',
    });
  });

  it('X-Didit-Test-Webhook: true en sandbox → empilé normalement', () => {
    const brut = corps({ environment: 'sandbox' });
    expect(
      recevoir(brut, signes(brut, { autres: { 'x-didit-test-webhook': 'true' } }), 'sandbox'),
    ).toMatchObject({
      code: 200,
      effet: 'empiler',
    });
  });

  it('le corps decision n’est pas lu : un status Declined ou une decision absurde ne change rien', () => {
    const brut = corps({ status: 'Declined', decision: 42 });
    expect(recevoir(brut, signes(brut))).toMatchObject({
      code: 200,
      effet: 'empiler',
      sessionId: 'sess-123',
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Le JSON canonique
// ═══════════════════════════════════════════════════════════════════════════

describe('jsonCanonique', () => {
  it('trie les clés récursivement (objets imbriqués et objets dans les tableaux)', () => {
    expect(jsonCanonique({ b: 1, a: { d: [{ z: 1, y: 2 }], c: null } })).toBe(
      '{"a":{"c":null,"d":[{"y":2,"z":1}]},"b":1}',
    );
  });

  it('conserve l’ordre des tableaux', () => {
    expect(jsonCanonique([3, 1, 2])).toBe('[3,1,2]');
  });

  it('n’échappe pas l’Unicode et n’ajoute aucun espace', () => {
    const s = jsonCanonique({ nom: 'Andréa', ville: 'Fianarantsoa' });
    expect(s).toBe('{"nom":"Andréa","ville":"Fianarantsoa"}');
    expect(s).not.toContain('\\u');
    expect(s).not.toMatch(/\s/);
  });

  it('les valeurs scalaires passent telles quelles', () => {
    expect(jsonCanonique('é')).toBe('"é"');
    expect(jsonCanonique(1.5)).toBe('1.5');
    expect(jsonCanonique(null)).toBe('null');
  });
});
