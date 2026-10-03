/**
 * F0.6 — la lecture du verdict, en mémoire (spec technique §6.2, D3, D4)
 *
 * On n'éprouve ici que les fonctions PURES de `verification.ts` :
 * `lireVerdict`, `estMajeur`, `empreintePiece`. Les décisions sont construites
 * à la main (`decision(partiel)`), l'horloge et le poivre sont fixes : aucun
 * test ne dépend du jour où il tourne.
 *
 * Deux choses que seule une batterie de tests garde vraies :
 *
 *   - **l'ordre des motifs** — la minorité l'emporte sur tout (c'est le seul
 *     refus définitif), un échec du visage ne se déguise jamais en motif de
 *     pièce, un refus sans cause lisible n'invente pas de cause ;
 *   - **D3** — ce qui sort de `lireVerdict` ne contient ni la date de
 *     naissance, ni le numéro de pièce, ni l'état émetteur.
 */
import { describe, expect, it } from 'vitest';

import type { Decision } from './prestataire/didit.js';
import { empreintePiece, estMajeur, lireVerdict } from './verification.js';

const MAINTENANT = new Date('2026-09-26T12:00:00Z');
const POIVRE = 'poivre-de-test';
const O = { poivre: POIVRE, maintenant: MAINTENANT } as const;

const NAISSANCE_MAJEUR = '1990-05-14';
const NAISSANCE_17_ANS = '2009-09-26';
const ETAT = 'MDG';
const NUMERO = '101234567890';

type Piece = NonNullable<Decision['id_verifications']>[number];
type Controle = NonNullable<Decision['liveness_checks']>[number];

function piece(p: Partial<Piece> = {}): Piece {
  return {
    status: 'Approved',
    warnings: [],
    date_of_birth: NAISSANCE_MAJEUR,
    expiration_date: '2031-01-01',
    issuing_state: ETAT,
    document_number: NUMERO,
    ...p,
  };
}

function controle(status = 'Approved', risques: string[] = []): Controle {
  return { status, warnings: risques.map((risk) => ({ risk })) };
}

/** Une décision entièrement approuvée, que chaque test abîme d'une seule façon. */
function decision(p: Partial<Decision> = {}): Decision {
  return {
    session_id: 'sess-123',
    status: 'Approved',
    id_verifications: [piece()],
    liveness_checks: [controle()],
    face_matches: [controle()],
    aml_screenings: [controle()],
    ...p,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Le cas nominal
// ═══════════════════════════════════════════════════════════════════════════

describe('lireVerdict — le cas nominal', () => {
  it('Approved + majeur + numéro → motif null, tout vrai, empreinte HMAC de 64 hex', () => {
    const v = lireVerdict(decision(), O);
    expect(v).toEqual({
      pieceOk: true,
      vivaciteOk: true,
      visageOk: true,
      amlOk: true,
      majeur: true,
      nomConcordant: true,
      avertissements: [],
      empreinte: empreintePiece(POIVRE, ETAT, NUMERO),
      motif: null,
    });
    expect(v.empreinte).toMatch(/^[0-9a-f]{64}$/);
  });

  it('D3 : ni la date de naissance, ni le numéro, ni l’état émetteur, ni l’expiration ne sortent', () => {
    const d = decision({
      id_verifications: [
        piece({ document_number: '101 234 567 890', expiration_date: '2031-07-19' }),
      ],
    });
    const texte = JSON.stringify(lireVerdict(d, O));
    for (const interdit of [
      NAISSANCE_MAJEUR,
      '1990',
      '101234567890',
      '101 234',
      ETAT,
      '2031-07-19',
    ]) {
      expect(texte, interdit).not.toContain(interdit);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// L'ordre des motifs (§6.2)
// ═══════════════════════════════════════════════════════════════════════════

describe('lireVerdict — la minorité l’emporte', () => {
  it('17 ans, tout le reste approuvé → MINEUR (la seconde barrière, indépendante de Didit)', () => {
    const v = lireVerdict(
      decision({ id_verifications: [piece({ date_of_birth: NAISSANCE_17_ANS })] }),
      O,
    );
    expect(v.majeur).toBe(false);
    expect(v.motif).toBe('MINEUR');
  });

  it.each(['MINIMUM_AGE_NOT_MET', 'AGE_BELOW_MINIMUM'])(
    'avertissement %s → MINEUR, même avec une date de naissance majeure',
    (risque) => {
      const v = lireVerdict(
        decision({ id_verifications: [piece({ warnings: [{ risk: risque }] })] }),
        O,
      );
      expect(v.majeur).toBe(false);
      expect(v.motif).toBe('MINEUR');
    },
  );

  it('MINEUR l’emporte sur une pièce refusée, falsifiée et expirée', () => {
    const d = decision({
      status: 'Declined',
      id_verifications: [
        piece({
          status: 'Declined',
          date_of_birth: NAISSANCE_17_ANS,
          expiration_date: '2020-01-01',
          warnings: [{ risk: 'SCREEN_CAPTURE_DETECTED' }, { risk: 'DOCUMENT_EXPIRED' }],
        }),
      ],
      liveness_checks: [controle('Declined')],
    });
    expect(lireVerdict(d, O).motif).toBe('MINEUR');
  });
});

describe('lireVerdict — le visage', () => {
  it('liveness_checks Declined → VISAGE_NON_CONFORME', () => {
    const v = lireVerdict(
      decision({ status: 'Declined', liveness_checks: [controle('Declined')] }),
      O,
    );
    expect(v.vivaciteOk).toBe(false);
    expect(v.motif).toBe('VISAGE_NON_CONFORME');
  });

  it('liveness Declined avec un code de falsification sur le contrôle → jamais un motif de pièce', () => {
    const d = decision({
      status: 'Declined',
      liveness_checks: [controle('Declined', ['SCREEN_CAPTURE_DETECTED', 'PRINTED_COPY_DETECTED'])],
    });
    const motif = lireVerdict(d, O).motif;
    expect(motif).toBe('VISAGE_NON_CONFORME');
    expect(motif).not.toMatch(/^PIECE_/);
  });

  it('liveness Declined sans aucune pièce lue → VISAGE_NON_CONFORME, pas PIECE_ILLISIBLE', () => {
    const d = decision({
      status: 'Declined',
      id_verifications: null,
      liveness_checks: [controle('Declined')],
    });
    expect(lireVerdict(d, O).motif).toBe('VISAGE_NON_CONFORME');
  });

  it('face_matches Declined → VISAGE_DIFFERENT', () => {
    const v = lireVerdict(
      decision({ status: 'Declined', face_matches: [controle('Declined')] }),
      O,
    );
    expect(v.visageOk).toBe(false);
    expect(v.motif).toBe('VISAGE_DIFFERENT');
  });

  it('vivacité ET correspondance refusées → VISAGE_NON_CONFORME (la vivacité d’abord)', () => {
    const d = decision({
      status: 'Declined',
      liveness_checks: [controle('Declined')],
      face_matches: [controle('Declined')],
    });
    expect(lireVerdict(d, O).motif).toBe('VISAGE_NON_CONFORME');
  });
});

describe('lireVerdict — la pièce', () => {
  it.each([
    'SCREEN_CAPTURE_DETECTED',
    'PRINTED_COPY_DETECTED',
    'PORTRAIT_MANIPULATION_DETECTED',
    'MRZ_VALIDATION_FAILED',
  ])('id Declined + %s → PIECE_NON_AUTHENTIQUE', (risque) => {
    const d = decision({
      status: 'Declined',
      id_verifications: [piece({ status: 'Declined', warnings: [{ risk: risque }] })],
    });
    const v = lireVerdict(d, O);
    expect(v.pieceOk).toBe(false);
    expect(v.motif).toBe('PIECE_NON_AUTHENTIQUE');
  });

  it('id Declined + DOCUMENT_EXPIRED → PIECE_EXPIREE', () => {
    const d = decision({
      status: 'Declined',
      id_verifications: [piece({ status: 'Declined', warnings: [{ risk: 'DOCUMENT_EXPIRED' }] })],
    });
    expect(lireVerdict(d, O).motif).toBe('PIECE_EXPIREE');
  });

  it('expiration passée alors que tout est Approved → PIECE_EXPIREE (JP relit la date)', () => {
    const d = decision({ id_verifications: [piece({ expiration_date: '2026-09-25' })] });
    const v = lireVerdict(d, O);
    expect(v.pieceOk).toBe(true);
    expect(v.motif).toBe('PIECE_EXPIREE');
  });

  it('expiration le jour même → pas expirée', () => {
    const d = decision({ id_verifications: [piece({ expiration_date: '2026-09-26' })] });
    expect(lireVerdict(d, O).motif).toBeNull();
  });

  it('PIECE_EXPIREE l’emporte sur une falsification', () => {
    const d = decision({
      status: 'Declined',
      id_verifications: [
        piece({
          status: 'Declined',
          warnings: [{ risk: 'SCREEN_CAPTURE_DETECTED' }, { risk: 'DOCUMENT_EXPIRED' }],
        }),
      ],
    });
    expect(lireVerdict(d, O).motif).toBe('PIECE_EXPIREE');
  });

  it('id Declined sans aucun code → PIECE_ILLISIBLE', () => {
    const d = decision({
      status: 'Declined',
      id_verifications: [piece({ status: 'Declined', warnings: null })],
    });
    expect(lireVerdict(d, O).motif).toBe('PIECE_ILLISIBLE');
  });

  it('un motif de pièce l’emporte sur un visage refusé', () => {
    const d = decision({
      status: 'Declined',
      id_verifications: [piece({ status: 'Declined' })],
      liveness_checks: [controle('Declined')],
    });
    expect(lireVerdict(d, O).motif).toBe('PIECE_ILLISIBLE');
  });
});

describe('lireVerdict — le nom Mobile Money', () => {
  it('FULL_NAME_MISMATCH_WITH_PROVIDED sur une pièce refusée → NOM_MOBILE_MONEY_DIFFERENT, nomConcordant false', () => {
    const d = decision({
      status: 'Declined',
      id_verifications: [
        piece({ status: 'Declined', warnings: [{ risk: 'FULL_NAME_MISMATCH_WITH_PROVIDED' }] }),
      ],
    });
    const v = lireVerdict(d, O);
    expect(v.nomConcordant).toBe(false);
    expect(v.motif).toBe('NOM_MOBILE_MONEY_DIFFERENT');
  });

  it('FULL_NAME_MISMATCH_WITH_PROVIDED en simple avertissement sur une pièce approuvée → NOM_MOBILE_MONEY_DIFFERENT', () => {
    const d = decision({
      id_verifications: [piece({ warnings: [{ risk: 'FULL_NAME_MISMATCH_WITH_PROVIDED' }] })],
    });
    const v = lireVerdict(d, O);
    expect(v.nomConcordant).toBe(false);
    expect(v.motif).toBe('NOM_MOBILE_MONEY_DIFFERENT');
  });

  it('DATA_INCONSISTENT (incohérence interne à la pièce) n’est PAS une discordance de nom', () => {
    const d = decision({
      id_verifications: [piece({ warnings: [{ risk: 'DATA_INCONSISTENT' }] })],
    });
    const v = lireVerdict(d, O);
    expect(v.nomConcordant).toBe(true);
    expect(v.motif).toBeNull();
  });

  it('le visage l’emporte sur le nom', () => {
    const d = decision({
      status: 'Declined',
      id_verifications: [piece({ warnings: [{ risk: 'FULL_NAME_MISMATCH_WITH_PROVIDED' }] })],
      face_matches: [controle('Declined')],
    });
    expect(lireVerdict(d, O).motif).toBe('VISAGE_DIFFERENT');
  });
});

describe('lireVerdict — le contrôle complémentaire et les refus sans cause', () => {
  it('aml Declined → CONTROLE_COMPLEMENTAIRE', () => {
    const v = lireVerdict(
      decision({ status: 'Declined', aml_screenings: [controle('Declined')] }),
      O,
    );
    expect(v.amlOk).toBe(false);
    expect(v.motif).toBe('CONTROLE_COMPLEMENTAIRE');
  });

  it('le nom l’emporte sur l’AML (l’AML ne dit pas quoi corriger, il passe en dernier)', () => {
    const d = decision({
      status: 'Declined',
      id_verifications: [piece({ warnings: [{ risk: 'FULL_NAME_MISMATCH_WITH_PROVIDED' }] })],
      aml_screenings: [controle('Declined')],
    });
    expect(lireVerdict(d, O).motif).toBe('NOM_MOBILE_MONEY_DIFFERENT');
  });

  it('status Declined sans aucun contrôle en échec → CONTROLE_COMPLEMENTAIRE (on n’invente pas de cause)', () => {
    expect(lireVerdict(decision({ status: 'Declined' }), O).motif).toBe('CONTROLE_COMPLEMENTAIRE');
  });

  it('status In Review sans échec → CONTROLE_COMPLEMENTAIRE (tout ce qui n’est pas Approved)', () => {
    expect(lireVerdict(decision({ status: 'In Review' }), O).motif).toBe('CONTROLE_COMPLEMENTAIRE');
  });
});

describe('lireVerdict — Approved mais JP ne peut pas faire ses contrôles', () => {
  it('Approved sans date de naissance → PIECE_ILLISIBLE, majeur null', () => {
    const v = lireVerdict(decision({ id_verifications: [piece({ date_of_birth: null })] }), O);
    expect(v.majeur).toBeNull();
    expect(v.motif).toBe('PIECE_ILLISIBLE');
  });

  it('Approved avec une date de naissance mal formée → PIECE_ILLISIBLE', () => {
    const v = lireVerdict(
      decision({ id_verifications: [piece({ date_of_birth: '14/05/1990' })] }),
      O,
    );
    expect(v.majeur).toBeNull();
    expect(v.motif).toBe('PIECE_ILLISIBLE');
  });

  it('Approved sans document_number → PIECE_ILLISIBLE, empreinte null', () => {
    const v = lireVerdict(
      decision({ id_verifications: [piece({ document_number: undefined })] }),
      O,
    );
    expect(v.empreinte).toBeNull();
    expect(v.motif).toBe('PIECE_ILLISIBLE');
  });

  it('Approved sans issuing_state → empreinte null, PIECE_ILLISIBLE', () => {
    const v = lireVerdict(decision({ id_verifications: [piece({ issuing_state: null })] }), O);
    expect(v.empreinte).toBeNull();
    expect(v.motif).toBe('PIECE_ILLISIBLE');
  });

  it('Approved sans aucune pièce → PIECE_ILLISIBLE, pieceOk et nomConcordant null', () => {
    const v = lireVerdict(decision({ id_verifications: [] }), O);
    expect(v.pieceOk).toBeNull();
    expect(v.nomConcordant).toBeNull();
    expect(v.motif).toBe('PIECE_ILLISIBLE');
  });
});

describe('lireVerdict — les booléens et les avertissements', () => {
  it('contrôle absent (null, undefined ou tableau vide) → booléen null, pas false', () => {
    const v = lireVerdict(
      decision({ liveness_checks: null, face_matches: undefined, aml_screenings: [] }),
      O,
    );
    expect(v.vivaciteOk).toBeNull();
    expect(v.visageOk).toBeNull();
    expect(v.amlOk).toBeNull();
    // Absent n'est pas refusé : aucun motif n'en naît.
    expect(v.motif).toBeNull();
  });

  it('un seul contrôle non approuvé parmi plusieurs → false', () => {
    const v = lireVerdict(
      decision({ status: 'Declined', face_matches: [controle('Approved'), controle('In Review')] }),
      O,
    );
    expect(v.visageOk).toBe(false);
  });

  it('les avertissements de tous les contrôles sont réunis, dédoublonnés et triés', () => {
    const d = decision({
      id_verifications: [piece({ warnings: [{ risk: 'LOW_QUALITY' }, { risk: 'AAA_CODE' }] })],
      liveness_checks: [controle('Approved', ['LOW_QUALITY', 'ZZZ_CODE'])],
      face_matches: [controle('Approved', ['MMM_CODE'])],
      aml_screenings: [controle('Approved', ['AAA_CODE'])],
    });
    expect(lireVerdict(d, O).avertissements).toEqual([
      'AAA_CODE',
      'LOW_QUALITY',
      'MMM_CODE',
      'ZZZ_CODE',
    ]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// La majorité, en date d'Antananarivo (UTC+3)
// ═══════════════════════════════════════════════════════════════════════════

describe('estMajeur', () => {
  it('18 ans pile le jour de l’anniversaire → true', () => {
    expect(estMajeur('2008-09-26', MAINTENANT)).toBe(true);
  });

  it('la veille des 18 ans → false', () => {
    expect(estMajeur('2008-09-27', MAINTENANT)).toBe(false);
  });

  it('un anniversaire le 27 est atteint à 2026-09-26T22:00:00Z (déjà le 27 à Antananarivo)', () => {
    expect(estMajeur('2008-09-27', new Date('2026-09-26T22:00:00Z'))).toBe(true);
  });

  it('… mais pas à 2026-09-26T20:59:59Z (encore le 26 à Antananarivo)', () => {
    expect(estMajeur('2008-09-27', new Date('2026-09-26T20:59:59Z'))).toBe(false);
    expect(estMajeur('2008-09-27', new Date('2026-09-26T21:00:00Z'))).toBe(true);
  });

  it('largement majeur → true ; 17 ans → false', () => {
    expect(estMajeur(NAISSANCE_MAJEUR, MAINTENANT)).toBe(true);
    expect(estMajeur(NAISSANCE_17_ANS, MAINTENANT)).toBe(false);
  });

  it.each(['1990/05/14', '14-05-1990', '1990-5-14', '', '1990-05-14T00:00:00Z', 'inconnue'])(
    'format invalide « %s » → null',
    (date) => {
      expect(estMajeur(date, MAINTENANT)).toBeNull();
    },
  );
});

// ═══════════════════════════════════════════════════════════════════════════
// L'empreinte de la pièce (D4)
// ═══════════════════════════════════════════════════════════════════════════

describe('empreintePiece', () => {
  it('HMAC-SHA256 hexadécimal de 64 caractères', () => {
    expect(empreintePiece(POIVRE, ETAT, NUMERO)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('insensible à la casse et aux espaces du numéro, et à la casse / aux bords de l’état', () => {
    const reference = empreintePiece(POIVRE, 'MDG', 'AB123456');
    expect(empreintePiece(POIVRE, 'MDG', 'ab 12 34\t56')).toBe(reference);
    expect(empreintePiece(POIVRE, ' mdg ', ' ab123456 ')).toBe(reference);
  });

  it('différente si le poivre change', () => {
    expect(empreintePiece('autre-poivre', ETAT, NUMERO)).not.toBe(
      empreintePiece(POIVRE, ETAT, NUMERO),
    );
  });

  it('différente si l’état émetteur change (même numéro, autre pays)', () => {
    expect(empreintePiece(POIVRE, 'FRA', NUMERO)).not.toBe(empreintePiece(POIVRE, ETAT, NUMERO));
  });

  it('ne contient pas le numéro en clair', () => {
    expect(empreintePiece(POIVRE, ETAT, NUMERO)).not.toContain(NUMERO);
  });
});
