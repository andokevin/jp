/**
 * F0.6 — le client Didit, sans réseau (spec technique §4)
 *
 * Un faux `fetch` est injecté par `OptionsDidit.fetch` : chaque test lit ce que
 * le client A ENVOYÉ (en-têtes, corps) et ce qu'il fait de ce qu'on lui RÉPOND.
 * Trois familles d'invariants, et chacune casserait en silence sans test :
 *
 *   - le contrat sortant — la clé, le corps de `POST /v3/session/`, et
 *     l'absence de `metadata` (tout ce qu'on y mettrait reviendrait dans
 *     chaque webhook) ;
 *   - le tri des erreurs — 429/5xx/réseau se réessaient
 *     (`PrestataireIndisponible`), un 4xx est notre faute et ne se réessaie pas ;
 *   - D3 appliqué au typage — un champ que `DecisionSchema` ne nomme pas
 *     (image, nom complet, adresse) ne sort pas de `lireDecision`.
 */
import { describe, expect, it, vi } from 'vitest';

import {
  creerClientDidit,
  decouperNom,
  PrestataireIndisponible,
  type OptionsDidit,
} from './didit.js';

const CLE = 'cle-api-de-test';
const URL_BASE = 'https://verification.didit.test';

interface Appel {
  readonly url: string;
  readonly init: RequestInit;
}

/** Un faux `fetch` qui rend toujours la même réponse et garde trace des appels. */
function fauxFetch(reponse: () => Response | Promise<Response>) {
  const appels: Appel[] = [];
  const f = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    appels.push({ url: String(url), init: init ?? {} });
    return Promise.resolve(reponse());
  }) as unknown as typeof fetch;
  return { f, appels };
}

function json(corps: unknown, status = 200): Response {
  return new Response(JSON.stringify(corps), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function client(f: typeof fetch, options: Partial<OptionsDidit> = {}) {
  return creerClientDidit({
    cleApi: CLE,
    fluxId: 'flux-kyc-1',
    urlBase: URL_BASE,
    urlRetour: 'jp://verification/retour',
    fetch: f,
    ...options,
  });
}

const SESSION_CREEE = {
  session_id: 'sess-123',
  session_number: 42,
  url: 'https://verify.didit.test/session/abc',
  status: 'Not Started',
  workflow_id: 'flux-kyc-1',
  workflow_version: 3,
  vendor_data: 'user-1',
};

const DEMANDE = { vendorData: 'user-1', nomTitulaire: 'Rakoto Jean Claude', langue: 'fr' } as const;

function entetes(appel: Appel): Record<string, string> {
  return appel.init.headers as Record<string, string>;
}

// ═══════════════════════════════════════════════════════════════════════════
// Le nom déclaré
// ═══════════════════════════════════════════════════════════════════════════

describe('decouperNom — premier mot = nom de famille (convention CIN)', () => {
  it('« Rakoto Jean Claude » → last_name Rakoto, first_name « Jean Claude »', () => {
    expect(decouperNom('Rakoto Jean Claude')).toEqual({
      last_name: 'Rakoto',
      first_name: 'Jean Claude',
    });
  });

  it('un seul mot → last_name seul, AUCUNE clé first_name (pas même undefined)', () => {
    const r = decouperNom('Rakoto');
    expect(r).toEqual({ last_name: 'Rakoto' });
    expect(Object.keys(r)).toEqual(['last_name']);
  });

  it('les espaces multiples, en tête et en fin ne produisent pas de mot vide', () => {
    expect(decouperNom('  Rakoto   Jean \t Claude  ')).toEqual({
      last_name: 'Rakoto',
      first_name: 'Jean Claude',
    });
  });

  it('ne touche ni aux accents ni à la casse (ce n’est pas une normalisation)', () => {
    expect(decouperNom('RAKOTOÉ andré')).toEqual({ last_name: 'RAKOTOÉ', first_name: 'andré' });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Créer une session (§4.1)
// ═══════════════════════════════════════════════════════════════════════════

describe('creerSession — le contrat sortant', () => {
  it('appelle POST {urlBase}/v3/session/ avec la clé dans x-api-key', async () => {
    const { f, appels } = fauxFetch(() => json(SESSION_CREEE, 201));
    await client(f).creerSession(DEMANDE);

    expect(appels).toHaveLength(1);
    expect(appels[0]!.url).toBe(`${URL_BASE}/v3/session/`);
    expect(appels[0]!.init.method).toBe('POST');
    expect(entetes(appels[0]!)['x-api-key']).toBe(CLE);
    expect(entetes(appels[0]!)['content-type']).toBe('application/json');
  });

  it('envoie exactement workflow_id, vendor_data, language, callback, callback_method, expected_details', async () => {
    const { f, appels } = fauxFetch(() => json(SESSION_CREEE, 201));
    await client(f).creerSession(DEMANDE);

    const corps = JSON.parse(appels[0]!.init.body as string) as Record<string, unknown>;
    expect(corps).toEqual({
      workflow_id: 'flux-kyc-1',
      vendor_data: 'user-1',
      language: 'fr',
      callback: 'jp://verification/retour',
      callback_method: 'initiator',
      expected_details: { last_name: 'Rakoto', first_name: 'Jean Claude' },
    });
  });

  it('n’envoie PAS de metadata (elle reviendrait dans chaque webhook)', async () => {
    const { f, appels } = fauxFetch(() => json(SESSION_CREEE, 201));
    await client(f).creerSession(DEMANDE);

    const corps = JSON.parse(appels[0]!.init.body as string) as Record<string, unknown>;
    expect(corps).not.toHaveProperty('metadata');
  });

  it('mappe la réponse 201 vers SessionPrestataire', async () => {
    const { f } = fauxFetch(() => json(SESSION_CREEE, 201));
    await expect(client(f).creerSession(DEMANDE)).resolves.toEqual({
      sessionId: 'sess-123',
      url: 'https://verify.didit.test/session/abc',
      statut: 'Not Started',
      fluxId: 'flux-kyc-1',
      fluxVersion: 3,
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Le tri des erreurs — réessayable ou non
// ═══════════════════════════════════════════════════════════════════════════

describe('le tri des erreurs', () => {
  it.each([500, 502, 503, 429])(
    'HTTP %i → PrestataireIndisponible portant le statut',
    async (status) => {
      const { f } = fauxFetch(() => json({ detail: 'x' }, status));
      const erreur = await client(f)
        .creerSession(DEMANDE)
        .catch((e: unknown) => e);
      expect(erreur).toBeInstanceOf(PrestataireIndisponible);
      expect((erreur as PrestataireIndisponible).statutHttp).toBe(status);
    },
  );

  it('fetch qui lève (coupure réseau) → PrestataireIndisponible(null)', async () => {
    const f = vi.fn(() => Promise.reject(new TypeError('fetch failed'))) as unknown as typeof fetch;
    const erreur = await client(f)
      .lireDecision('sess-123')
      .catch((e: unknown) => e);
    expect(erreur).toBeInstanceOf(PrestataireIndisponible);
    expect((erreur as PrestataireIndisponible).statutHttp).toBeNull();
  });

  it('HTTP 400 → Error ordinaire, PAS PrestataireIndisponible (insister ne corrige rien)', async () => {
    const { f } = fauxFetch(() => json({ detail: 'workflow_id invalide' }, 400));
    const erreur = await client(f)
      .creerSession(DEMANDE)
      .catch((e: unknown) => e);
    expect(erreur).toBeInstanceOf(Error);
    expect(erreur).not.toBeInstanceOf(PrestataireIndisponible);
    expect((erreur as Error).message).toContain('HTTP 400');
  });

  it('le message d’erreur ne recopie pas le corps de la réponse', async () => {
    const { f } = fauxFetch(() => json({ detail: 'Rakoto Jean Claude 1990-01-01' }, 403));
    const erreur = (await client(f)
      .lireDecision('sess-123')
      .catch((e: unknown) => e)) as Error;
    expect(erreur.message).not.toContain('Rakoto');
    expect(erreur.message).not.toContain('1990');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Lire la décision (§4.2) — D3 au typage
// ═══════════════════════════════════════════════════════════════════════════

/** Une réponse de décision v3 telle que Didit la renvoie, avec ce qu'on NE doit PAS garder. */
const DECISION_BRUTE = {
  session_id: 'sess-123',
  status: 'Approved',
  vendor_data: 'user-1',
  metadata: { secret: 'x' },
  // Champ singulier v2 : ignoré.
  id_verification: { status: 'Declined', full_name: 'V2 Singulier' },
  id_verifications: [
    {
      status: 'Approved',
      warnings: [{ risk: 'LOW_QUALITY', feature: 'x', short_description: 'y' }],
      date_of_birth: '1990-01-01',
      expiration_date: '2030-01-01',
      issuing_state: 'MDG',
      document_number: '101 234 567 890',
      full_name: 'Rakoto Jean Claude',
      first_name: 'Jean Claude',
      last_name: 'Rakoto',
      address: 'Lot II A 12 Antananarivo',
      front_image: 'https://images.didit.test/front.jpg',
      back_image: 'https://images.didit.test/back.jpg',
      portrait_image: 'https://images.didit.test/portrait.jpg',
    },
  ],
  liveness_checks: [{ status: 'Approved', reference_image: 'https://images.didit.test/live.jpg' }],
  face_matches: [
    { status: 'Approved', score: 97, source_image: 'https://images.didit.test/s.jpg' },
  ],
  aml_screenings: [{ status: 'Approved', hits: [{ name: 'Rakoto' }] }],
};

describe('lireDecision — seuls les champs nommés entrent (D3)', () => {
  it('appelle GET /v3/session/{id}/decision/ avec l’identifiant encodé', async () => {
    const { f, appels } = fauxFetch(() => json(DECISION_BRUTE));
    await client(f).lireDecision('sess/1 2');
    expect(appels[0]!.url).toBe(`${URL_BASE}/v3/session/sess%2F1%202/decision/`);
    expect(appels[0]!.init.method).toBe('GET');
    expect(entetes(appels[0]!)['x-api-key']).toBe(CLE);
    // Pas de corps, donc pas de content-type.
    expect(entetes(appels[0]!)).not.toHaveProperty('content-type');
  });

  it('garde les champs du schéma', async () => {
    const { f } = fauxFetch(() => json(DECISION_BRUTE));
    const d = await client(f).lireDecision('sess-123');
    expect(d.session_id).toBe('sess-123');
    expect(d.status).toBe('Approved');
    expect(d.id_verifications?.[0]).toEqual({
      status: 'Approved',
      warnings: [{ risk: 'LOW_QUALITY' }],
      date_of_birth: '1990-01-01',
      expiration_date: '2030-01-01',
      issuing_state: 'MDG',
      document_number: '101 234 567 890',
    });
  });

  it('retire images, nom complet, adresse, metadata et champs v2 singuliers', async () => {
    const { f } = fauxFetch(() => json(DECISION_BRUTE));
    const d = await client(f).lireDecision('sess-123');
    const texte = JSON.stringify(d);

    for (const interdit of [
      'front_image',
      'back_image',
      'portrait_image',
      'reference_image',
      'source_image',
      'full_name',
      'first_name',
      'last_name',
      'address',
      'metadata',
      'vendor_data',
      'hits',
      'score',
      'https://images.didit.test',
      'Rakoto',
      'Antananarivo',
      'V2 Singulier',
    ]) {
      expect(texte, interdit).not.toContain(interdit);
    }
    expect(d).not.toHaveProperty('id_verification');
  });
});

describe('lienPiece — le seul lecteur des champs d’image', () => {
  it.each([
    ['recto', 'https://images.didit.test/front.jpg'],
    ['verso', 'https://images.didit.test/back.jpg'],
    ['portrait', 'https://images.didit.test/portrait.jpg'],
  ] as const)('%s → le bon champ', async (type, attendu) => {
    const { f } = fauxFetch(() => json(DECISION_BRUTE));
    await expect(client(f).lienPiece('sess-123', type)).resolves.toBe(attendu);
  });

  it('pas de pièce dans la décision → null, sans lever', async () => {
    const { f } = fauxFetch(() => json({ session_id: 'sess-123', status: 'In Progress' }));
    await expect(client(f).lienPiece('sess-123', 'recto')).resolves.toBeNull();
  });

  it('champ d’image absent → null', async () => {
    const { f } = fauxFetch(() =>
      json({ id_verifications: [{ front_image: 'https://images.didit.test/f.jpg' }] }),
    );
    await expect(client(f).lienPiece('sess-123', 'verso')).resolves.toBeNull();
  });
});
