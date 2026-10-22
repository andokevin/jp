/** F1.15 — la feuille « Je prends », machine à états (D3, RA-4 à RA-6). */
import { describe, expect, it } from 'vitest';
import { ApiRequestFailed, Offline } from '@jp/identite';

import {
  appliquerPreferee,
  apresRelecture,
  autresDisponibles,
  resteApresRupture,
  changerQuantite,
  choisir,
  envoyer,
  etatInitial,
  issue,
  peutEnvoyer,
  quantiteDemandee,
  taillePreferee,
  type VarianteFeuille,
} from './feuille.js';

const V = (id: string, size: string, available: number): VarianteFeuille => ({
  id,
  size,
  color: 'Bleu',
  available,
  soldOut: available === 0,
});
const S = V('s', 'S', 0);
const M = V('m', 'M', 3);
const L = V('l', 'L', 20);
const TOUTES = [S, M, L];

const R = (status: 'active' | 'queued' | 'expired' | 'cancelled') => ({
  id: '0192f0a0-0000-7000-8000-000000000001',
  variantId: 'm',
  quantity: 1,
  status,
  origin: 'catalogue' as const,
  expiresAt: null,
  remainingS: status === 'active' ? 1800 : null,
  position: status === 'queued' ? 1 : null,
  suspended: false,
});

describe('F1.15 — présélection (RA-4)', () => {
  it('la taille du profil si elle est disponible ; jamais une épuisée', () => {
    expect(taillePreferee(TOUTES, { haut: 'm' })).toBe('m');
    expect(taillePreferee(TOUTES, { haut: 'S' })).toBeNull();
    expect(taillePreferee(TOUTES, { haut: 'S', bas: 'L' })).toBe('l');
  });

  it('sinon la seule disponible ; sinon rien', () => {
    expect(taillePreferee([S, M], null)).toBe('m');
    expect(taillePreferee(TOUTES, null)).toBeNull();
  });

  it('la reprise après inscription prime sur la préférence', () => {
    expect(etatInitial(TOUTES, 'm', { variantId: 'l', quantite: 4 })).toEqual({
      etape: 'choix',
      variantId: 'l',
      quantite: 4,
      reprise: true,
    });
    // Revue — la variante reprise est gardée même « épuisée » (sa propre
    // réservation la rend indisponible) : la demande part, le serveur tranche.
    const r = etatInitial(TOUTES, 'm', { variantId: 's', quantite: 2 });
    expect(r).toMatchObject({ variantId: 's', quantite: 2, reprise: true });
    expect(peutEnvoyer(r, TOUTES)).toBe(true);
    // Une variante inconnue (retirée) : la préférence reprend la main.
    expect(etatInitial(TOUTES, 'm', { variantId: 'x', quantite: 2 })).toMatchObject({
      variantId: 'm',
    });
  });
});

describe('F1.15 — revue : le profil arrivé tard', () => {
  it('s’applique tant que rien n’est choisi, jamais par-dessus un choix', () => {
    const vide = etatInitial(TOUTES, null);
    expect(appliquerPreferee(vide, TOUTES, 'm')).toMatchObject({ variantId: 'm' });
    const choisi = choisir(vide, TOUTES, 'l');
    expect(appliquerPreferee(choisi, TOUTES, 'm')).toBe(choisi);
  });
});

describe('F1.15 — choix et quantité (RA-5)', () => {
  it('une épuisée ne se choisit pas', () => {
    const e = etatInitial(TOUTES, 'm');
    expect(choisir(e, TOUTES, 's')).toBe(e);
  });

  it('quantité bornée au disponible et à 10 ; pas de sélecteur à 1', () => {
    const e = etatInitial(TOUTES, 'm');
    expect(changerQuantite(e, TOUTES, 9)).toMatchObject({ quantite: 3 });
    const l = choisir(e, TOUTES, 'l');
    expect(changerQuantite(l, TOUTES, 50)).toMatchObject({ quantite: 10 });
    expect(changerQuantite(l, TOUTES, 0)).toMatchObject({ quantite: 1 });
    expect(quantiteDemandee(V('u', 'M', 1))).toBe(false);
    expect(quantiteDemandee(M)).toBe(true);
  });

  it('sans variante choisie, rien ne part', () => {
    const e = etatInitial(TOUTES, null);
    expect(peutEnvoyer(e, TOUTES)).toBe(false);
    expect(envoyer(e, TOUTES)).toBe(e);
  });
});

describe('F1.15 — la réponse décide (RA-6)', () => {
  const enVol = envoyer(etatInitial(TOUTES, 'm'), TOUTES);
  const refus = (code: string) => new ApiRequestFailed(409, { code, message: 'x' } as never);

  it('201 → réservée ; 202 → en file', () => {
    expect(enVol.etape).toBe('envoi');
    expect(issue(enVol, { ok: true, reservation: R('active') }).etape).toBe('reservee');
    expect(issue(enVol, { ok: true, reservation: R('queued') }).etape).toBe('enFile');
  });

  it('409 stock → rupture, avec les autres tailles encore disponibles de la fiche relue', () => {
    const r = issue(enVol, { ok: false, erreur: refus('STOCK_INSUFFISANT') });
    expect(r).toEqual({ etape: 'rupture', variantId: 'm' });
    const relue = [S, V('m', 'M', 0), L];
    expect(autresDisponibles(r, relue).map((v) => v.id)).toEqual(['l']);
    expect(resteApresRupture(r, relue)).toBe(0);
    // Revue — la quantité voulue dépassait le stock : il en reste, la demandée d'abord.
    const moins = [S, V('m', 'M', 1), L];
    expect(resteApresRupture(r, moins)).toBe(1);
    expect(autresDisponibles(r, moins).map((v) => v.id)).toEqual(['m', 'l']);
    expect(choisir(r, relue, 'l')).toEqual({ etape: 'choix', variantId: 'l', quantite: 1 });
  });

  it('409 encaissement / impossible → indisponible ; réseau → erreur réessayable', () => {
    expect(issue(enVol, { ok: false, erreur: refus('ENCAISSEMENT_INDISPONIBLE') })).toEqual({
      etape: 'indisponible',
      motif: 'encaissement',
    });
    expect(issue(enVol, { ok: false, erreur: refus('RESERVATION_IMPOSSIBLE') })).toMatchObject({
      motif: 'impossible',
    });
    const e = issue(enVol, { ok: false, erreur: new Offline('x') });
    expect(e).toMatchObject({ etape: 'erreur', horsLigne: true });
    expect(peutEnvoyer(e, TOUTES)).toBe(true);
  });
});

describe('F3.10 — la réservation expire sous les yeux', () => {
  const reservee = { etape: 'reservee', reservation: R('active') } as const;

  it('relue « expired » → la carte « Reprendre » ; annulée → retour au choix', () => {
    expect(apresRelecture(reservee, R('expired'), TOUTES, 'm')).toEqual({
      etape: 'expiree',
      reservation: R('expired'),
    });
    expect(apresRelecture(reservee, R('cancelled'), TOUTES, 'm').etape).toBe('choix');
  });

  it('une autre réservation relue, ou aucune : rien ne bouge', () => {
    const autre = { ...R('expired'), id: '0192f0a0-0000-7000-8000-000000000002' };
    expect(apresRelecture(reservee, autre, TOUTES, 'm')).toBe(reservee);
    expect(apresRelecture(reservee, null, TOUTES, 'm')).toBe(reservee);
  });

  it('« Reprendre » renvoie la même demande — même épuisée à l’écran, le serveur tranche', () => {
    const expiree = apresRelecture(reservee, R('expired'), TOUTES, 'm');
    const epuisee = [S, V('m', 'M', 0), L];
    expect(peutEnvoyer(expiree, epuisee)).toBe(true);
    expect(envoyer(expiree, epuisee)).toEqual({ etape: 'envoi', variantId: 'm', quantite: 1 });
  });
});
