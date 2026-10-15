/**
 * F3.1 — le panier côté écran : lecture en quatre états, relue au bon moment.
 *
 * Ordre d'exécution :
 *   1. l'adresse connue (`adresseId` n'est plus `undefined`) → `GET /panier` ;
 *   2. chaque réponse est posée avec l'instant de sa réception (`recuMs`) :
 *      les minuteurs des lignes décomptent depuis lui (RR-10) ;
 *   3. relue à la première échéance (`prochaineRelectureMs`), au retour au
 *      premier plan (les minuteurs ont pu finir en arrière-plan), après un
 *      retrait, et quand l'adresse change ;
 *   4. entre deux lectures, les lignes parties au bout de leur temps sont
 *      gardées dans `expirees` (« Reprendre »).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { cart } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { useEconomie } from '../../../noyau/EconomieContexte.js';
import { horlogeMs } from '../../achat/hooks/useMinuteur.js';
import { ClientPanier } from '../api.js';
import { expireesEntre, prochaineRelectureMs, type LigneExpiree } from '../panier-vue.js';

export type EtatPanier =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'pret'; readonly panier: cart.Cart; readonly recuMs: number }
  | { readonly etat: 'erreur' }
  | { readonly etat: 'horsLigne' };

export function usePanier(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
  /** `undefined` : le carnet n'est pas encore lu — on attend ; `null` : aucune adresse. */
  readonly adresseId: string | null | undefined;
}) {
  const dataSaver = useEconomie().actif;
  const client = useMemo(
    () => new ClientPanier({ base: o.base, language: o.language, token: o.token, dataSaver }),
    [o.base, o.language, o.token, dataSaver],
  );
  const [etat, setEtat] = useState<EtatPanier>({ etat: 'chargement' });
  const [expirees, setExpirees] = useState<readonly LigneExpiree[]>([]);
  const dernier = useRef<{ panier: cart.Cart; recuMs: number } | null>(null);
  const retirees = useRef(new Set<string>());
  // Seule la dernière lecture écrit (même garde que `useCarnet`).
  const tour = useRef(0);

  const lire = useCallback(() => {
    if (o.adresseId === undefined) return;
    const moi = (tour.current += 1);
    // Un panier affiché reste pendant la relecture : pas de clignotement.
    setEtat((e) => (e.etat === 'pret' ? e : { etat: 'chargement' }));
    client.lire(o.adresseId).then(
      (panier) => {
        if (moi !== tour.current) return;
        const recuMs = horlogeMs();
        const avant = dernier.current;
        const parties = avant
          ? expireesEntre(avant.panier, panier, retirees.current, (recuMs - avant.recuMs) / 1000)
          : [];
        if (parties.length > 0) setExpirees((x) => [...x, ...parties]);
        dernier.current = { panier, recuMs };
        setEtat({ etat: 'pret', panier, recuMs });
      },
      (e: unknown) =>
        moi === tour.current && setEtat({ etat: e instanceof Offline ? 'horsLigne' : 'erreur' }),
    );
  }, [client, o.adresseId]);

  useEffect(() => {
    lire();
    return () => {
      tour.current += 1;
    };
  }, [lire]);

  // À la première échéance : la ligne échue quitte le panier.
  const panier = etat.etat === 'pret' ? etat.panier : null;
  useEffect(() => {
    if (!panier) return;
    const ms = prochaineRelectureMs(panier);
    if (ms === null) return;
    const t = setTimeout(lire, ms);
    return () => clearTimeout(t);
  }, [panier, lire]);

  // Au retour au premier plan.
  useEffect(() => {
    const abonnement = AppState.addEventListener('change', (e) => {
      if (e === 'active') lire();
    });
    return () => abonnement.remove();
  }, [lire]);

  /** Retirer une ligne : la réservation est annulée, puis le panier relu. Lève l'erreur de l'appel. */
  const retirer = useCallback(
    async (reservationId: string) => {
      retirees.current.add(reservationId);
      try {
        await client.retirer(reservationId);
      } finally {
        lire();
      }
    },
    [client, lire],
  );

  const oublierExpiree = useCallback((reservationId: string) => {
    setExpirees((x) => x.filter((e) => e.reservationId !== reservationId));
  }, []);

  const reessayer = useCallback(() => {
    setEtat({ etat: 'chargement' });
    lire();
  }, [lire]);

  return { etat, expirees, relire: lire, reessayer, retirer, oublierExpiree };
}

export type UsePanier = ReturnType<typeof usePanier>;
