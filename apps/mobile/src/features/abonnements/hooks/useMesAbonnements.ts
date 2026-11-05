/**
 * V2-3 (F7.15) — « Mes abonnements » : la liste, la page suivante, le réglage
 * des promotions par boutique (R-Q6) et « Ne plus suivre », optimistes.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { follow } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { ClientAbonnements } from '../api.js';
import { reglerDans, retirerDe } from '../vue.js';

export type EtatListe<T> =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'horsLigne' }
  | { readonly etat: 'erreur' }
  | { readonly etat: 'pret'; readonly elements: readonly T[]; readonly curseur: string | null };

export function useMesAbonnements(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
}) {
  const client = useMemo(
    () => new ClientAbonnements({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [etat, setEtat] = useState<EtatListe<follow.FollowedShop>>({ etat: 'chargement' });
  const tour = useRef(0);

  const recharger = useCallback(() => {
    const moi = (tour.current += 1);
    setEtat({ etat: 'chargement' });
    client.lister().then(
      (p) => {
        if (moi === tour.current) {
          setEtat({ etat: 'pret', elements: p.elements, curseur: p.curseurSuivant });
        }
      },
      (e: unknown) => {
        if (moi === tour.current) setEtat({ etat: e instanceof Offline ? 'horsLigne' : 'erreur' });
      },
    );
  }, [client]);

  useEffect(() => recharger(), [recharger]);

  const suite = useCallback(async () => {
    if (etat.etat !== 'pret' || !etat.curseur) return;
    try {
      const p = await client.lister(etat.curseur);
      setEtat({
        etat: 'pret',
        elements: [...etat.elements, ...p.elements],
        curseur: p.curseurSuivant,
      });
    } catch {
      // La page déjà lue reste ; « Voir plus » se retouche.
    }
  }, [client, etat]);

  /** R-Q6 — optimiste ; un échec rend le réglage d'avant. Rend `true` si c'est passé. */
  const regler = useCallback(
    async (f: follow.FollowedShop, promoNotifications: boolean) => {
      setEtat((e) =>
        e.etat === 'pret'
          ? { ...e, elements: reglerDans(e.elements, f.boutique.id, promoNotifications) }
          : e,
      );
      try {
        await client.regler(f.boutique.id, { promoNotifications });
        return true;
      } catch {
        setEtat((e) =>
          e.etat === 'pret'
            ? { ...e, elements: reglerDans(e.elements, f.boutique.id, !promoNotifications) }
            : e,
        );
        return false;
      }
    },
    [client],
  );

  const nePlusSuivre = useCallback(
    async (f: follow.FollowedShop) => {
      const avant = etat;
      setEtat((e) =>
        e.etat === 'pret' ? { ...e, elements: retirerDe(e.elements, f.boutique.id) } : e,
      );
      try {
        await client.nePlusSuivre(f.boutique.id);
      } catch {
        setEtat(avant);
      }
    },
    [client, etat],
  );

  return { etat, recharger, suite, regler, nePlusSuivre };
}

export type UseMesAbonnements = ReturnType<typeof useMesAbonnements>;
