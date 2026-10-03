/**
 * F0.6 — ce que les écrans de vérification supposent vrai
 *
 * Trois familles, et chacune couvre une chose qu'on ne verrait pas autrement :
 * les transitions *(sans React)*, le client HTTP *(sans serveur)*, et les mots
 * *(sans écran)*. Les cas qui DOIVENT passer sont testés autant que ceux qui
 * doivent échouer — sans eux, une règle trop large paraîtrait correcte.
 */
import { describe, expect, it } from 'vitest';
import type { verification } from '@jp/contracts';

import {
  canDeposit,
  canRetry,
  formatMsisdn,
  initialVerificationState,
  LONG_WAIT_MS,
  msisdnPlausible,
  normalizeMsisdn,
  reduceVerification,
  refusalMessage,
  returnStateFrom,
  REFUSAL_MESSAGES,
  VERIFICATION_LABELS,
  VerificationClient,
  viewOf,
  type VerificationState,
} from './index.js';

const MAINTENANT = Date.parse('2026-09-17T10:00:00.000Z');

function statut(p: Partial<verification.StatusResponse> = {}): verification.StatusResponse {
  return {
    statut: 'en_cours',
    dossierId: 'dossier-1',
    nomTitulaire: 'Rasoa Voahangy',
    reprisePossible: false,
    url: null,
    motif: null,
    refusDefinitif: false,
    deposeLe: new Date(MAINTENANT - 30_000).toISOString(),
    decideLe: null,
    ...p,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Le numéro Mobile Money
// ═══════════════════════════════════════════════════════════════════════════

describe('le numéro Mobile Money', () => {
  it.each([
    ['034 12 345 67', '0341234567'],
    ['+261 34 12 345 67', '0341234567'],
    ['261341234567', '0341234567'],
    ['0341234567', '0341234567'],
    // Sans le zéro ni l'indicatif : la personne a tapé ce qu'elle dit à voix haute.
    ['341234567', '0341234567'],
  ])('ramène « %s » à dix chiffres', (saisie, attendu) => {
    expect(normalizeMsisdn(saisie)).toBe(attendu);
  });

  it('affiche en groupes, jamais ce qui part au serveur', () => {
    expect(formatMsisdn('0341234567')).toBe('034 12 345 67');
    // Pendant la frappe, le groupe en cours ne doit pas disparaître.
    expect(formatMsisdn('03412')).toBe('034 12');
  });

  it('accepte un numéro de dix chiffres et refuse le reste', () => {
    expect(msisdnPlausible('034 12 345 67')).toBe(true);
    expect(msisdnPlausible('+261 34 12 345 67')).toBe(true);
    expect(msisdnPlausible('034 12 345')).toBe(false);
    expect(msisdnPlausible('')).toBe(false);
  });

  it('ne refuse PAS un préfixe inconnu — un opérateur peut en ouvrir un', () => {
    expect(msisdnPlausible('0391234567')).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// La vue du dossier
// ═══════════════════════════════════════════════════════════════════════════

describe('la vue du dossier', () => {
  it('rend null tant que le serveur n’a rien dit — ce n’est pas « aucun dossier »', () => {
    expect(viewOf(null, MAINTENANT)).toBeNull();
  });

  it('projette les quatre statuts', () => {
    expect(viewOf(statut({ statut: 'absente' }), MAINTENANT)).toBe('depot');
    expect(viewOf(statut({ statut: 'verifiee' }), MAINTENANT)).toBe('verifiee');
    expect(viewOf(statut({ statut: 'refusee', motif: 'PIECE_ILLISIBLE' }), MAINTENANT)).toBe(
      'refus',
    );
    expect(viewOf(statut(), MAINTENANT)).toBe('attente');
  });

  it('change de phrase au-delà de cinq minutes, sans changer de statut', () => {
    const vieux = statut({
      deposeLe: new Date(MAINTENANT - LONG_WAIT_MS - 1).toISOString(),
    });
    expect(vieux.statut).toBe('en_cours');
    expect(viewOf(vieux, MAINTENANT)).toBe('attente-longue');
  });

  it('propose la reprise AVANT l’attente — sinon on attend un verdict qui ne viendra pas', () => {
    const abandonne = statut({
      reprisePossible: true,
      deposeLe: new Date(MAINTENANT - LONG_WAIT_MS - 1).toISOString(),
    });
    expect(viewOf(abandonne, MAINTENANT)).toBe('reprise');
  });

  it('retombe sur l’attente si la date de dépôt est illisible', () => {
    expect(viewOf(statut({ deposeLe: 'pas-une-date' }), MAINTENANT)).toBe('attente');
    expect(viewOf(statut({ deposeLe: null }), MAINTENANT)).toBe('attente');
  });
});

describe('la reprise', () => {
  it('est offerte après un refus ordinaire et après une interruption', () => {
    expect(canRetry(statut({ statut: 'refusee', motif: 'PIECE_ILLISIBLE' }))).toBe(true);
    expect(canRetry(statut({ reprisePossible: true }))).toBe(true);
  });

  it('n’est JAMAIS offerte sur un refus définitif — R-V6', () => {
    const mineur = statut({ statut: 'refusee', motif: 'MINEUR', refusDefinitif: true });
    expect(canRetry(mineur)).toBe(false);
  });

  it('n’est pas offerte à une boutique déjà vérifiée', () => {
    expect(canRetry(statut({ statut: 'verifiee' }))).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Le formulaire
// ═══════════════════════════════════════════════════════════════════════════

describe('le formulaire de dépôt', () => {
  function avec(p: Partial<VerificationState> = {}): VerificationState {
    return { ...initialVerificationState(), ...p };
  }

  it('reformate le numéro à chaque frappe et efface l’erreur précédente', () => {
    const apres = reduceVerification(avec({ failure: { code: 'X', message: 'raté' } }), {
      type: 'setMsisdn',
      value: '0341234567',
    });
    expect(apres.msisdn).toBe('034 12 345 67');
    expect(apres.failure).toBeNull();
  });

  it('garde la saisie quand le serveur refuse', () => {
    const saisi = avec({ msisdn: '034 12 345 67', holder: 'Rasoa Voahangy', pending: true });
    const apres = reduceVerification(saisi, {
      type: 'failed',
      failure: { code: 'INDISPONIBLE', message: 'Réessayez.' },
    });
    expect(apres.msisdn).toBe('034 12 345 67');
    expect(apres.holder).toBe('Rasoa Voahangy');
    expect(apres.pending).toBe(false);
  });

  it('hors ligne efface l’erreur mais GARDE le dernier état connu', () => {
    const connu = statut();
    const apres = reduceVerification(
      avec({ status: connu, failure: { code: 'X', message: 'raté' } }),
      { type: 'wentOffline' },
    );
    expect(apres.offline).toBe(true);
    expect(apres.failure).toBeNull();
    expect(apres.status).toBe(connu);
  });

  it('oublie l’URL du prestataire une fois le navigateur ouvert', () => {
    const apres = reduceVerification(avec({ providerUrl: 'https://verify.example/s/abc' }), {
      type: 'providerUrlForgotten',
    });
    expect(apres.providerUrl).toBeNull();
  });

  it('remplace l’URL tenue par celle que le serveur vient de rendre', () => {
    const apres = reduceVerification(avec({ providerUrl: 'https://verify.example/vieille' }), {
      type: 'statusLoaded',
      status: statut({ reprisePossible: true, url: 'https://verify.example/neuve' }),
    });
    expect(apres.providerUrl).toBe('https://verify.example/neuve');
  });

  it('n’autorise le dépôt qu’avec les deux champs valides', () => {
    expect(canDeposit(avec({ msisdn: '034 12 345 67', holder: 'Rasoa Voahangy' }))).toBe(true);
    expect(canDeposit(avec({ msisdn: '034 12', holder: 'Rasoa Voahangy' }))).toBe(false);
    expect(canDeposit(avec({ msisdn: '034 12 345 67', holder: 'R' }))).toBe(false);
  });

  it('interdit le dépôt hors ligne, même avec des champs valides', () => {
    const pret = avec({ msisdn: '034 12 345 67', holder: 'Rasoa Voahangy', offline: true });
    expect(canDeposit(pret)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Le retour du navigateur
// ═══════════════════════════════════════════════════════════════════════════

describe('la page de retour', () => {
  it('sans paramètre, annonce « reçu » — le cas nominal, pas une erreur', () => {
    expect(returnStateFrom('')).toBe('recu');
    expect(returnStateFrom('?')).toBe('recu');
  });

  it('lit les états connus', () => {
    expect(returnStateFrom('?etat=interrompu')).toBe('interrompu');
    expect(returnStateFrom('?etat=recu&autre=1')).toBe('recu');
  });

  it('traite un état inconnu comme un lien invalide', () => {
    expect(returnStateFrom('?etat=approuve')).toBe('invalide');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Les motifs de refus — R-V3
// ═══════════════════════════════════════════════════════════════════════════

describe('les motifs de refus', () => {
  it('remplissent le nom déclaré', () => {
    const texte = refusalMessage('fr', 'NOM_MOBILE_MONEY_DIFFERENT', { nom: 'Rasoa Voahangy' });
    expect(texte).toContain('(Rasoa Voahangy)');
    expect(texte).not.toContain('{nom}');
  });

  it('laissent le gabarit plutôt que d’écrire « undefined »', () => {
    expect(refusalMessage('fr', 'NOM_MOBILE_MONEY_DIFFERENT')).toContain('{nom}');
  });

  it('rendent null quand il n’y a pas de refus', () => {
    expect(refusalMessage('fr', null)).toBeNull();
  });

  it('existent dans les deux langues, pour tous les motifs', () => {
    for (const langue of ['fr', 'mg'] as const) {
      for (const [motif, texte] of Object.entries(REFUSAL_MESSAGES[langue])) {
        expect(texte.length, `${langue}/${motif}`).toBeGreaterThan(20);
      }
    }
  });

  it('ne disent jamais « non conforme » ni « erreur technique »', () => {
    for (const texte of Object.values(REFUSAL_MESSAGES.fr)) {
      expect(texte.toLowerCase()).not.toContain('non conforme');
      expect(texte.toLowerCase()).not.toContain('erreur technique');
    }
  });

  it('ne nomment jamais le prestataire — du point de vue de la vendeuse, c’est JP qui vérifie', () => {
    const tout = [
      ...Object.values(REFUSAL_MESSAGES.fr),
      ...Object.values(REFUSAL_MESSAGES.mg),
      ...Object.values(VERIFICATION_LABELS.fr),
      ...Object.values(VERIFICATION_LABELS.mg),
    ].join(' ');
    expect(tout.toLowerCase()).not.toContain('didit');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Les libellés — et le malgache, 30 % plus long
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Deux budgets, tous deux estimés, et l'estimation est dite.
 *
 * Sur le plus étroit des écrans visés — 360 dp, moins 2 × 16 de marge, soit
 * 328 dp utiles — une serif à 27 px avance d'environ 13,5 dp par caractère,
 * donc ~24 par ligne et ~48 sur les deux lignes du titre. Un libellé de bouton,
 * en sans à 16 px, avance d'environ 9 dp : ~36 caractères sur une ligne, et on
 * garde une marge pour l'icône et le tourniquet.
 *
 * Ce n'est pas un moteur de rendu. Il ne dira pas qu'un titre est joli ; il
 * dira qu'un titre de soixante caractères déborde — et c'est toujours le
 * malgache qui déborde en premier.
 */
const BUDGET_TITRE = 48;
const BUDGET_BOUTON = 34;

describe('les libellés tiennent dans les deux langues', () => {
  it('aucune chaîne n’est vide', () => {
    for (const langue of ['fr', 'mg'] as const) {
      for (const [cle, valeur] of Object.entries(VERIFICATION_LABELS[langue])) {
        expect(valeur.trim().length, `${langue}.${cle}`).toBeGreaterThan(0);
      }
    }
  });

  it.each([
    'depositTitle',
    'handoffTitle',
    'statusTitle',
    'waitingTitle',
    'resumeTitle',
    'refusedTitle',
    'verifiedTitle',
    'errorTitle',
    'returnReceivedTitle',
    'returnInterruptedTitle',
    'returnInvalidTitle',
  ] as const)('le titre %s tient sur deux lignes', (cle) => {
    expect(VERIFICATION_LABELS.fr[cle].length, `fr.${cle}`).toBeLessThanOrEqual(BUDGET_TITRE);
    expect(VERIFICATION_LABELS.mg[cle].length, `mg.${cle}`).toBeLessThanOrEqual(BUDGET_TITRE);
  });

  it.each([
    'depositButton',
    'handoffButton',
    'resumeButton',
    'retryButton',
    'verifiedButton',
    'errorButton',
    'refreshButton',
    'returnOpenApp',
    'returnResumeApp',
    'waiting',
  ] as const)('le bouton %s ne tronque pas', (cle) => {
    expect(VERIFICATION_LABELS.fr[cle].length, `fr.${cle}`).toBeLessThanOrEqual(BUDGET_BOUTON);
    expect(VERIFICATION_LABELS.mg[cle].length, `mg.${cle}`).toBeLessThanOrEqual(BUDGET_BOUTON);
  });

  it('dit la langue du prestataire — sans elle, on l’apprend sur place', () => {
    // `DP-19` est une dette assumée, pas un détail d'intégration : la seule
    // étape en français d'un produit bilingue doit être annoncée AVANT le
    // départ, sur l'écran de passage de témoin.
    expect(VERIFICATION_LABELS.fr.handoffLanguageNotice.toLowerCase()).toContain('français');
    expect(VERIFICATION_LABELS.mg.handoffLanguageNotice.toLowerCase()).toContain('frantsay');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Le client HTTP
// ═══════════════════════════════════════════════════════════════════════════

function fauxFetch(reponses: (() => Response | Promise<Response>)[]) {
  const appels: { url: string; init: RequestInit }[] = [];
  let i = 0;
  const f = (async (url: string, init: RequestInit) => {
    appels.push({ url, init });
    return await (reponses[Math.min(i++, reponses.length - 1)] ?? (() => ok()))();
  }) as unknown as typeof fetch;
  return { f, appels };
}

const ok = (corps: unknown = { ok: true }) =>
  new Response(JSON.stringify(corps), { status: 200, headers: { 'Content-Type': 'text/plain' } });

const DEPOT = {
  dossierId: 'd-1',
  tentativeId: 't-1',
  url: 'https://verify.example/s/abc',
  expireLe: null,
  statut: 'en_cours',
};

describe('le client de vérification', () => {
  it('pose la clé d’idempotence sur le dépôt, jamais sur la lecture', async () => {
    const { f, appels } = fauxFetch([() => ok(DEPOT), () => ok(statut())]);
    const client = new VerificationClient({
      base: 'https://api.test',
      fetch: f,
      newKey: () => 'cle-fixe',
    });

    await client.deposit({ msisdn: '0341234567', nomTitulaire: 'Rasoa Voahangy' });
    await client.status();

    const enTetesDepot = appels[0]!.init.headers as Record<string, string>;
    const enTetesLecture = appels[1]!.init.headers as Record<string, string>;
    expect(enTetesDepot['Idempotency-Key']).toBe('cle-fixe');
    expect(enTetesLecture['Idempotency-Key']).toBeUndefined();
  });

  it('relit le jeton À CHAQUE appel — il tourne pendant qu’on est chez le prestataire', async () => {
    let jeton = 'vieux';
    const { f, appels } = fauxFetch([() => ok(statut()), () => ok(statut())]);
    const client = new VerificationClient({
      base: 'https://api.test',
      fetch: f,
      token: () => jeton,
    });

    await client.status();
    jeton = 'neuf';
    await client.status();

    expect((appels[0]!.init.headers as Record<string, string>)['Authorization']).toBe(
      'Bearer vieux',
    );
    expect((appels[1]!.init.headers as Record<string, string>)['Authorization']).toBe(
      'Bearer neuf',
    );
  });

  it('annonce la langue, et l’économie de données seulement si elle est demandée', async () => {
    const { f, appels } = fauxFetch([() => ok(statut()), () => ok(statut())]);
    await new VerificationClient({ base: 'https://api.test', fetch: f, language: 'mg' }).status();
    await new VerificationClient({
      base: 'https://api.test',
      fetch: f,
      language: 'mg',
      dataSaver: true,
    }).status();

    expect((appels[0]!.init.headers as Record<string, string>)['Accept-Language']).toBe('mg');
    expect((appels[0]!.init.headers as Record<string, string>)['X-Data-Saver']).toBeUndefined();
    expect((appels[1]!.init.headers as Record<string, string>)['X-Data-Saver']).toBe('1');
  });

  it('distingue le hors ligne d’une panne du serveur', async () => {
    const coupe = (async () => {
      throw new TypeError('network');
    }) as unknown as typeof fetch;
    const client = new VerificationClient({ base: 'https://api.test', fetch: coupe });
    await expect(client.status()).rejects.toMatchObject({ name: 'Offline' });

    const { f } = fauxFetch([
      () =>
        new Response(JSON.stringify({ code: 'INDISPONIBLE', message: 'Réessayez.' }), {
          status: 503,
        }),
    ]);
    const autre = new VerificationClient({ base: 'https://api.test', fetch: f });
    await expect(autre.status()).rejects.toMatchObject({ code: 'INDISPONIBLE' });
  });

  it('refuse une réponse qui ne respecte pas le contrat', async () => {
    const { f } = fauxFetch([() => ok({ statut: 'peut-etre' })]);
    const client = new VerificationClient({ base: 'https://api.test', fetch: f });
    await expect(client.status()).rejects.toThrow();
  });
});

describe('F0.7 — la feuille du badge', () => {
  it('ne promet rien sur le compte Mobile Money ni ne nomme le prestataire (critère 4)', () => {
    // Le titulaire Mobile Money est DÉCLARÉ, pas vérifié (DP-17) ; et la
    // vérification est faite « par JP », du point de vue de l'acheteuse.
    for (const langue of ['fr', 'mg'] as const) {
      const texte = VERIFICATION_LABELS[langue].badgeSheetBody.toLowerCase();
      expect(texte, langue).not.toMatch(/mobile\s*money|mvola|orange|airtel/);
      expect(texte, langue).not.toContain('didit');
    }
  });

  it('le badge et le titre de la feuille portent le libellé tranché', () => {
    expect(VERIFICATION_LABELS.fr.verifiedBadge).toBe('Boutique vérifiée');
    expect(VERIFICATION_LABELS.mg.verifiedBadge).toBe('Mpivarotra azo antoka');
    expect(VERIFICATION_LABELS.mg.badgeSheetTitle).toBe(VERIFICATION_LABELS.mg.verifiedBadge);
  });
});
