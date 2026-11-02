/**
 * Les lectures du catalogue côté boutique — F1.1
 *
 * `useCharge` : un chargement et ses trois états (chargement, prêt, erreur),
 * relançable. Le client est construit une fois par pile (`contexte.tsx`).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { category } from '@jp/contracts';
import type { Language } from '@jp/i18n';

import { ClientCatalogue } from '../api.js';

export type Charge<T> =
  | { readonly etat: 'chargement'; readonly donnee?: undefined; readonly erreur?: undefined }
  | { readonly etat: 'pret'; readonly donnee: T; readonly erreur?: undefined }
  | { readonly etat: 'erreur'; readonly erreur: unknown; readonly donnee?: undefined };

export function useCharge<T>(lire: () => Promise<T>) {
  const [etat, setEtat] = useState<Charge<T>>({ etat: 'chargement' });
  const tour = useRef(0);
  const recharger = useCallback(() => {
    const ce = (tour.current += 1);
    void lire().then(
      (donnee) => {
        if (tour.current === ce) setEtat({ etat: 'pret', donnee });
      },
      (erreur: unknown) => {
        // Une donnée déjà affichée reste : un rechargement raté ne vide pas l'écran.
        if (tour.current === ce) {
          setEtat((avant) => (avant.etat === 'pret' ? avant : { etat: 'erreur', erreur }));
        }
      },
    );
  }, [lire]);
  useEffect(() => {
    recharger();
    return () => {
      tour.current += 1;
    };
  }, [recharger]);
  return { etat, recharger };
}

/** Le client, reconstruit seulement si la base ou la langue changent. */
export function useClientCatalogue(options: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
}) {
  const { base, language, token } = options;
  return useMemo(() => new ClientCatalogue({ base, language, token }), [base, language, token]);
}

/** La boutique du compte : `donnee` vaut `null` tant qu'elle n'est pas ouverte. */
export function useBoutique(client: ClientCatalogue) {
  const lire = useCallback(() => client.boutique(), [client]);
  return useCharge(lire);
}

/** « Mes articles » : la première page. */
export function useMesArticles(client: ClientCatalogue) {
  const lire = useCallback(() => client.lister(), [client]);
  return useCharge(lire);
}

/** F1.19 (RC-4) — « Mes ventes » : relu à chaque ouverture de l'écran boutique. */
export function useTableauDeBord(client: ClientCatalogue) {
  const lire = useCallback(() => client.tableauDeBord(), [client]);
  return useCharge(lire);
}

/** Lot MVP 6 — « Mon argent » : relu à chaque ouverture de l'écran. */
export function useArgent(client: ClientCatalogue) {
  const lire = useCallback(() => client.argent(), [client]);
  return useCharge(lire);
}

/** Lot R — les retraits de la boutique, relus avec « Mon argent ». */
export function useRetraits(client: ClientCatalogue) {
  const lire = useCallback(() => client.retraits(), [client]);
  return useCharge(lire);
}

/** F1.7 (D4) — les catégories d'un univers : une lecture par pile, gardée ici. */
const CATEGORIES = new Map<string, Promise<readonly category.Category[]>>();

export function useCategories(client: ClientCatalogue, univers: string) {
  const lire = useCallback(() => {
    const deja = CATEGORIES.get(univers);
    if (deja) return deja;
    const p = client.categories(univers);
    CATEGORIES.set(univers, p);
    // Un échec n'est pas gardé : la lecture suivante réessaie.
    p.catch(() => CATEGORIES.delete(univers));
    return p;
  }, [client, univers]);
  return useCharge(lire);
}
