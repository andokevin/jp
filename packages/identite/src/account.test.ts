/**
 * F0.11 — « Mon compte », sans écran
 *
 * Ce qui est vérifié ici, c'est tout ce que les quatre écrans décident sans
 * dessiner : la classification des refus (403, 409, 404), les transitions,
 * les lignes de conséquences, le compte à rebours, et les libellés. Le rendu
 * React Native n'a pas de moteur de test dans ce dépôt ; la règle, elle, en a un.
 */
import { describe, expect, it } from 'vitest';
import type { account } from '@jp/contracts';

import { Offline } from './api.js';
import { AccountClient, AccountRequestFailed } from './account-api.js';
import {
  bannerOf,
  becameValid,
  blockerCards,
  canSubmitDeletion,
  confirmationPrompt,
  consequenceLines,
  countdownLabel,
  daysLeft,
  failureOf,
  failureText,
  homeViewOf,
  initialAccountState,
  noticeText,
  phaseOf,
  reduceAccount,
  showMismatch,
  type AccountEvent,
  type AccountState,
} from './account-flow.js';
import { ACCOUNT_LABELS } from './account-labels.js';

// ── Des comptes, du plus simple au plus chargé ───────────────────────────────
const ACTIF: account.AccountStatusResponse = {
  statut: 'active',
  suppressionPrevueLe: null,
  suppressionReportee: false,
  consequences: { cagnotte: 0, commandesPassees: 0, avis: 0, boutique: false },
  blocages: [],
};
const PROGRAMME: account.AccountStatusResponse = {
  ...ACTIF,
  statut: 'deactivated',
  suppressionPrevueLe: '2026-10-27T09:00:00.000Z',
};
const BLOCAGE_ACHAT: account.Blocker = {
  code: 'COMMANDE_EN_COURS_ACHAT',
  nombre: 1,
  commandeId: 'cmd-1',
};

const jouer = (events: readonly AccountEvent[], depart: AccountState = initialAccountState) =>
  events.reduce(reduceAccount, depart);

const charge = (a: account.AccountStatusResponse) => jouer([{ type: 'load-ok', account: a }]);

// ── Un faux `fetch`, comme dans `api.test.ts` ────────────────────────────────
function fauxFetch(statut: number, body: unknown) {
  const appels: { url: string; method: string; headers: Record<string, string>; body: unknown }[] =
    [];
  const f = (async (url: string | URL, init?: RequestInit) => {
    appels.push({
      url: String(url),
      method: String(init?.method),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
    });
    return {
      ok: statut >= 200 && statut < 300,
      status: statut,
      json: async () => body,
    } as Response;
  }) as unknown as typeof fetch;
  return { f, appels };
}

describe('F0.11 — le client', () => {
  it('lit le jeton à chaque appel et pose une clé sur les écritures seulement', async () => {
    const { f, appels } = fauxFetch(200, ACTIF);
    let jeton = 'a';
    const client = new AccountClient({
      base: 'https://api.jp.mg',
      language: 'mg',
      token: () => jeton,
      fetch: f,
      newKey: () => 'cle-1',
    });
    await client.status();
    jeton = 'b';
    await client.deactivate();

    expect(appels[0]).toMatchObject({ url: 'https://api.jp.mg/moi/compte', method: 'GET' });
    expect(appels[0]?.headers['Authorization']).toBe('Bearer a');
    expect(appels[0]?.headers['Idempotency-Key']).toBeUndefined();
    expect(appels[1]?.headers['Authorization']).toBe('Bearer b');
    expect(appels[1]?.headers['Idempotency-Key']).toBe('cle-1');
    expect(appels[1]?.headers['Accept-Language']).toBe('mg');
  });

  it('envoie la saisie telle quelle : le serveur normalise avec la même règle', async () => {
    const { f, appels } = fauxFetch(202, PROGRAMME);
    const client = new AccountClient({ base: '', fetch: f });
    await client.requestDeletion(' supprimer ');
    expect(appels[0]).toMatchObject({
      url: '/moi/suppression',
      method: 'POST',
      body: { confirmation: ' supprimer ' },
    });
  });

  it('annule par DELETE, sans corps', async () => {
    const { f, appels } = fauxFetch(200, ACTIF);
    await new AccountClient({ base: '', fetch: f }).cancelDeletion();
    expect(appels[0]).toMatchObject({ method: 'DELETE', body: undefined });
  });

  it('garde le statut ET les blocages d’un 409', async () => {
    const { f } = fauxFetch(409, {
      code: 'SUPPRESSION_BLOQUEE',
      message: 'bloquée',
      blocages: [BLOCAGE_ACHAT],
    });
    const erreur = await new AccountClient({ base: '', fetch: f })
      .requestDeletion('SUPPRIMER')
      .catch((e: unknown) => e);
    expect(erreur).toBeInstanceOf(AccountRequestFailed);
    expect((erreur as AccountRequestFailed).status).toBe(409);
    expect(failureOf(erreur)).toEqual({ kind: 'blocked', blocages: [BLOCAGE_ACHAT] });
  });

  it('distingue une coupure d’un refus', async () => {
    const f = (async () => {
      throw new TypeError('réseau');
    }) as unknown as typeof fetch;
    await expect(new AccountClient({ base: '', fetch: f }).status()).rejects.toBeInstanceOf(
      Offline,
    );
  });

  it('demande un code de preuve avec la finalité « reverify »', async () => {
    const { f, appels } = fauxFetch(202, { ok: true, expiresInS: 600 });
    await new AccountClient({ base: '', fetch: f }).requestReverifyCode('hanta@jp.mg');
    expect(appels[0]).toMatchObject({
      url: '/identite/otp/emettre',
      body: { email: 'hanta@jp.mg', purpose: 'reverify' },
    });
  });
});

describe('F0.11 — les refus, classés par geste à faire', () => {
  const refus = (status: number, body: unknown) =>
    new AccountRequestFailed(status, body as AccountRequestFailed['body']);

  it.each([
    [refus(403, { code: 'REVERIFICATION_REQUISE', message: 'm' }), 'reverify'],
    [refus(403, { code: 'COMPTE_SUSPENDU', message: 'm' }), 'suspended'],
    [refus(404, { code: 'SUPPRESSION_ABSENTE', message: 'm' }), 'nothing-to-cancel'],
    [refus(500, null), 'other'],
    [new Offline('x'), 'offline'],
    [new Error('inattendue'), 'other'],
  ])('%#', (erreur, kind) => {
    expect(failureOf(erreur).kind).toBe(kind);
  });

  it('un 409 sans blocages lisibles n’affiche pas un écran bloqué muet', () => {
    expect(failureOf(refus(409, { code: 'SUPPRESSION_BLOQUEE', message: 'm' }))).toEqual({
      kind: 'other',
      message: 'm',
    });
  });
});

describe('F0.11 — les transitions', () => {
  it('un rechargement raté garde le dernier état connu', () => {
    const s = jouer(
      [{ type: 'load-start' }, { type: 'load-failed', failure: { kind: 'other', message: '' } }],
      charge(ACTIF),
    );
    expect(s.account).toEqual(ACTIF);
    expect(s.loadFailed).toBe(false);
  });

  it('un fetch rejeté ne prouve pas la coupure : erreur avec « Réessayer », boutons vivants', () => {
    const s = jouer([{ type: 'load-failed', failure: { kind: 'offline' } }]);
    expect(s).toMatchObject({ offline: false, loadFailed: true, loading: false });
  });

  it('seul l’abonnement pose « hors ligne », et une réponse reçue le lève', () => {
    const hors = reduceAccount(charge(ACTIF), { type: 'offline' });
    expect(hors.offline).toBe(true);
    expect(reduceAccount(hors, { type: 'load-ok', account: ACTIF }).offline).toBe(false);
  });

  it('un envoi raté faute de réseau garde le bouton allumé et dit « réessayez »', () => {
    const s = jouer(
      [
        { type: 'send', gesture: 'cancel' },
        { type: 'send-failed', gesture: 'cancel', failure: { kind: 'offline' } },
      ],
      charge(PROGRAMME),
    );
    expect(s).toMatchObject({ offline: false, pending: null });
    expect(failureText('fr', s, 'cancel')).toBe(ACCOUNT_LABELS.fr.accountErrorSendFailed);
  });

  it('une lecture périmée est jetée sans toucher au compte', () => {
    const s = jouer([{ type: 'load-start' }, { type: 'load-dropped' }], charge(PROGRAMME));
    expect(s).toMatchObject({ account: PROGRAMME, loading: false });
  });

  it('un seul geste à la fois', () => {
    const s = jouer(
      [
        { type: 'send', gesture: 'deactivate' },
        { type: 'send', gesture: 'reactivate' },
      ],
      charge(ACTIF),
    );
    expect(s.pending).toBe('deactivate');
  });

  it('403 : la modale s’ouvre et la saisie reste', () => {
    const s = jouer(
      [
        { type: 'type', value: 'supprimer' },
        { type: 'send', gesture: 'delete' },
        { type: 'send-failed', gesture: 'delete', failure: { kind: 'reverify' } },
      ],
      charge(ACTIF),
    );
    expect(s).toMatchObject({ proofRequested: true, confirmation: 'supprimer', pending: null });
    expect(s.failure).toBeNull();
  });

  it('abandon de la preuve : champ intact, message dit', () => {
    const s = jouer(
      [
        { type: 'type', value: 'SUPPRIMER' },
        { type: 'send', gesture: 'delete' },
        { type: 'send-failed', gesture: 'delete', failure: { kind: 'reverify' } },
        { type: 'proof-abandoned' },
      ],
      charge(ACTIF),
    );
    expect(s).toMatchObject({
      proofRequested: false,
      confirmation: 'SUPPRIMER',
      notice: 'reverify-abandoned',
    });
  });

  it('409 : les blocages reçus remplacent ceux du chargement, le champ est vidé', () => {
    const s = jouer(
      [
        { type: 'type', value: 'SUPPRIMER' },
        { type: 'blur' },
        { type: 'send', gesture: 'delete' },
        {
          type: 'send-failed',
          gesture: 'delete',
          failure: { kind: 'blocked', blocages: [BLOCAGE_ACHAT] },
        },
      ],
      charge(ACTIF),
    );
    expect(s.account?.blocages).toEqual([BLOCAGE_ACHAT]);
    expect(s).toMatchObject({
      confirmation: '',
      confirmationTouched: false,
      notice: 'blocked-now',
    });
    expect(canSubmitDeletion(s)).toBe(false);
  });

  it('202 : l’état reçu est celui de D, la saisie est oubliée', () => {
    const s = jouer(
      [
        { type: 'type', value: 'SUPPRIMER' },
        { type: 'send', gesture: 'delete' },
        { type: 'sent', gesture: 'delete', account: PROGRAMME },
      ],
      charge(ACTIF),
    );
    expect(phaseOf(s.account!)).toBe('scheduled');
    expect(s.confirmation).toBe('');
  });

  it('annulation et réactivation s’annoncent', () => {
    expect(
      jouer([{ type: 'sent', gesture: 'cancel', account: ACTIF }], charge(PROGRAMME)).notice,
    ).toBe('cancelled');
    expect(
      jouer(
        [{ type: 'sent', gesture: 'reactivate', account: ACTIF }],
        charge({ ...ACTIF, statut: 'deactivated' }),
      ).notice,
    ).toBe('reactivated');
  });

  it('403 suspendu à la réactivation : la pastille passe à « Suspendu » tout de suite', () => {
    const s = jouer(
      [
        { type: 'send', gesture: 'reactivate' },
        { type: 'send-failed', gesture: 'reactivate', failure: { kind: 'suspended' } },
      ],
      charge({ ...ACTIF, statut: 'deactivated' }),
    );
    expect(phaseOf(s.account!)).toBe('suspended');
    expect(failureText('fr', s, 'reactivate')).toBe(
      ACCOUNT_LABELS.fr.accountErrorReactivateSuspended,
    );
  });

  it('une frappe efface le refus d’envoi de la suppression', () => {
    const s = jouer(
      [
        { type: 'type', value: 'SUPPRIMER' },
        { type: 'send', gesture: 'delete' },
        { type: 'send-failed', gesture: 'delete', failure: { kind: 'other', message: '' } },
        { type: 'type', value: 'SUPPRIME' },
      ],
      charge(ACTIF),
    );
    expect(s.failure).toBeNull();
  });
});

describe('F0.11 — ce que les écrans lisent', () => {
  it('A : les lignes selon l’état', () => {
    expect(homeViewOf(ACTIF)).toMatchObject({
      tone: 'success',
      showDeactivate: true,
      showDelete: true,
      showScheduledRow: false,
      showReactivate: false,
    });
    expect(homeViewOf({ ...ACTIF, statut: 'deactivated' })).toMatchObject({
      tone: 'neutral',
      showDeactivate: false,
      showDelete: true,
      showReactivate: true,
    });
    expect(homeViewOf(PROGRAMME)).toMatchObject({
      tone: 'danger',
      showDelete: false,
      showScheduledRow: true,
      showReactivate: false,
    });
    expect(homeViewOf({ ...ACTIF, statut: 'suspended' })).toMatchObject({
      showDeactivate: false,
      showDelete: false,
      showReactivate: false,
    });
  });

  it('une suppression programmée l’emporte sur la suspension : l’annulation reste possible', () => {
    expect(phaseOf({ ...PROGRAMME, statut: 'suspended' })).toBe('scheduled');
  });

  it('le bandeau', () => {
    expect(bannerOf(null)).toBeNull();
    expect(bannerOf(ACTIF)).toBeNull();
    expect(bannerOf({ ...ACTIF, statut: 'deactivated' })).toBe('deactivated');
    expect(bannerOf(PROGRAMME)).toBe('deletion');
    expect(bannerOf({ ...ACTIF, statut: 'suspended' })).toBe('suspended');
  });

  it.each([
    // 30 jours pile, 29 j et 1 h → 30 (ceil), une minute → 1, passé → 0, horloge en retard → 30
    ['2026-10-27T09:00:00.000Z', '2026-09-27T09:00:00.000Z', 30],
    ['2026-10-27T09:00:00.000Z', '2026-09-28T08:00:00.000Z', 30],
    ['2026-10-27T09:00:00.000Z', '2026-10-27T08:59:00.000Z', 1],
    ['2026-10-27T09:00:00.000Z', '2026-10-28T00:00:00.000Z', 0],
    ['2026-10-27T09:00:00.000Z', '2026-07-01T00:00:00.000Z', 30],
    ['pas une date', '2026-10-01T00:00:00.000Z', 0],
  ])('jours restants avant %s à %s : %i', (echeance, maintenant, attendu) => {
    expect(daysLeft(echeance, Date.parse(maintenant))).toBe(attendu);
  });

  it('le compte à rebours dit « Aujourd’hui », « 1 jour », « N jours »', () => {
    expect(countdownLabel('fr', 0)).toBe('Aujourd’hui');
    expect(countdownLabel('fr', 1)).toBe('Dans 1 jour');
    expect(countdownLabel('fr', 27)).toBe('Dans 27 jours');
    expect(countdownLabel('mg', 27)).toBe('Afaka 27 andro');
  });

  it('les conséquences : seulement les applicables, profil toujours, dans l’ordre', () => {
    const format = (n: number) => `${n} Ar`;
    expect(consequenceLines('fr', ACTIF.consequences, format).map((l) => l.key)).toEqual([
      'profile',
    ]);
    const tout = consequenceLines(
      'fr',
      { cagnotte: 4500, commandesPassees: 12, avis: 3, boutique: true },
      format,
    );
    expect(tout.map((l) => l.key)).toEqual(['cagnotte', 'orders', 'reviews', 'shop', 'profile']);
    expect(tout[0]).toMatchObject({
      text: 'Votre cagnotte de 4500 Ar sera perdue',
      amount: '4500 Ar',
    });
    expect(tout[1]?.text).toBe('Vos 12 commandes passées ne seront plus consultables');
    expect(
      consequenceLines('fr', { ...ACTIF.consequences, commandesPassees: 1 }, format)[0]?.text,
    ).toBe(ACCOUNT_LABELS.fr.accountConsequenceOrdersOne);
  });

  it('les cartes bloquantes : la commande nommée ouvre la commande, sinon la liste', () => {
    const [une, plusieurs, vente] = blockerCards('fr', [
      BLOCAGE_ACHAT,
      { code: 'COMMANDE_EN_COURS_ACHAT', nombre: 3, commandeId: null },
      { code: 'COMMANDE_EN_COURS_VENTE', nombre: 1, commandeId: null },
    ]);
    expect(une).toMatchObject({
      title: '1 commande en cours',
      action: 'Voir ma commande',
      target: { to: 'order', orderId: 'cmd-1' },
    });
    expect(plusieurs).toMatchObject({
      title: '3 commandes en cours',
      action: 'Voir mes commandes',
      target: { to: 'orders' },
    });
    expect(vente).toMatchObject({
      title: '1 commande à traiter dans votre boutique',
      target: { to: 'studio' },
    });
  });

  it('le libellé du champ affiche le mot de la langue de l’écran', () => {
    expect(confirmationPrompt('fr')).toBe('TAPEZ « SUPPRIMER » POUR CONFIRMER');
    expect(confirmationPrompt('mg')).toBe('SORATY « FAFAO » HANAMAFISANA');
  });

  it('le bouton destructif : mot exact, aucun blocage, réseau, rien en vol', () => {
    const pret = jouer([{ type: 'type', value: 'supprimer' }], charge(ACTIF));
    expect(canSubmitDeletion(pret)).toBe(true);
    // FAFAO passe aussi sur l'écran français (D-11)
    expect(canSubmitDeletion(reduceAccount(pret, { type: 'type', value: 'fafao' }))).toBe(true);
    expect(canSubmitDeletion(reduceAccount(pret, { type: 'type', value: 'SUPRIMER' }))).toBe(false);
    expect(canSubmitDeletion(reduceAccount(pret, { type: 'offline' }))).toBe(false);
    expect(canSubmitDeletion(reduceAccount(pret, { type: 'send', gesture: 'delete' }))).toBe(false);
    expect(
      canSubmitDeletion(
        jouer(
          [{ type: 'type', value: 'supprimer' }],
          charge({ ...ACTIF, blocages: [BLOCAGE_ACHAT] }),
        ),
      ),
    ).toBe(false);
    expect(
      canSubmitDeletion(reduceAccount(initialAccountState, { type: 'type', value: 'x' })),
    ).toBe(false);
  });

  it('« ce n’est pas le mot » seulement après sortie du champ, avec une valeur fausse', () => {
    const faux = jouer([{ type: 'type', value: 'supp' }], charge(ACTIF));
    expect(showMismatch(faux)).toBe(false);
    expect(showMismatch(reduceAccount(faux, { type: 'blur' }))).toBe(true);
    expect(showMismatch(jouer([{ type: 'blur' }], charge(ACTIF)))).toBe(false);
  });

  it('l’annonce « mot correct » ne se fait qu’à la transition', () => {
    expect(becameValid('SUPPRIME', 'SUPPRIMER')).toBe(true);
    expect(becameValid('SUPPRIMER', 'SUPPRIMER ')).toBe(false);
    expect(becameValid('SUPPRIMER', 'SUPPRIME')).toBe(false);
  });

  it('hors ligne, le message sous le bouton dit pourquoi il est éteint', () => {
    const s = reduceAccount(charge(ACTIF), { type: 'offline' });
    expect(failureText('fr', s, 'delete')).toBe(ACCOUNT_LABELS.fr.accountErrorOfflineAction);
  });

  it('une panne sans message rend le texte générique ; un message serveur est préféré', () => {
    const avec = (message: string) =>
      jouer(
        [
          { type: 'send', gesture: 'cancel' },
          { type: 'send-failed', gesture: 'cancel', failure: { kind: 'other', message } },
        ],
        charge(PROGRAMME),
      );
    expect(failureText('fr', avec(''), 'cancel')).toBe(ACCOUNT_LABELS.fr.accountErrorSendFailed);
    expect(failureText('fr', avec('Trop de tentatives'), 'cancel')).toBe('Trop de tentatives');
    expect(failureText('fr', avec(''), 'delete')).toBeNull();
  });

  it('chaque annonce a son texte', () => {
    for (const n of [
      'reactivated',
      'cancelled',
      'blocked-now',
      'nothing-to-cancel',
      'reverify-abandoned',
    ] as const) {
      expect(noticeText('mg', n).length).toBeGreaterThan(0);
    }
  });
});

describe('F0.11 — les libellés', () => {
  const MG = ACCOUNT_LABELS.mg as unknown as Record<string, string>;
  const FR = ACCOUNT_LABELS.fr as unknown as Record<string, string>;

  it('les deux catalogues portent les mêmes clés et les mêmes jetons', () => {
    expect(Object.keys(MG).sort()).toEqual(Object.keys(FR).sort());
    const jetons = (s: string) => (s.match(/\{[a-zA-Z]+\}/g) ?? []).sort();
    for (const cle of Object.keys(FR)) {
      expect(jetons(MG[cle]!), cle).toEqual(jetons(FR[cle]!));
      expect(FR[cle]!.trim(), cle).not.toBe('');
    }
  });

  it('aucun blocage obsolète : ni solde à retirer, ni litige (DP-05, DP-07)', () => {
    const tout = JSON.stringify(ACCOUNT_LABELS).toLowerCase();
    for (const mot of ['solde', 'retrait', 'litige', 'signalement']) {
      expect(tout, mot).not.toContain(mot);
    }
  });

  it('le mot affiché est un mot accepté par le serveur, dans chaque langue', () => {
    expect(ACCOUNT_LABELS.fr.accountConfirmWord).toBe('SUPPRIMER');
    expect(ACCOUNT_LABELS.mg.accountConfirmWord).toBe('FAFAO');
  });

  /**
   * Les libellés courts — titres, boutons, pastilles, liens, bandeau — ne
   * doivent pas dépasser 1,3 fois le français en malgache *(design §7)* : au-delà,
   * un bouton qui tient en français passe sur deux lignes en malgache.
   */
  it.each([
    'accountTitle',
    'accountStatusLabel',
    'accountStatusActive',
    'accountStatusDeactivated',
    'accountStatusDeletionScheduled',
    'accountStatusSuspended',
    'accountDeactivateRow',
    'accountDeleteRow',
    'accountDeleteRowHelp',
    'accountReactivateButton',
    'accountDeactivateButton',
    'accountDeleteButton',
    'accountDeleteAlternative',
    'accountScheduledTitle',
    'accountCancelButton',
    'accountBannerDeactivated',
    'accountBannerReactivate',
    'accountBannerDeletion',
    'accountBannerCancel',
    'accountBannerSuspended',
  ])('%s tient dans 1,3 × le français', (cle) => {
    expect(MG[cle]!.length / FR[cle]!.length).toBeLessThanOrEqual(1.3);
  });
});
