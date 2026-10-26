/**
 * Lot B — la découverte : la lecture, la catégorie choisie, la page suivante.
 *
 * Quatre états, comme chaque écran (design system §8.1) : chargement, prêt,
 * hors ligne, erreur. Une fois prêt, une nouvelle lecture (catégorie changée,
 * retour au premier plan, « tirer pour actualiser ») **garde l'écran affiché**
 * avec `enCours` : les puces de catégorie ne disparaissent pas sous le doigt
 * qui vient d'en choisir une.
 *
 * Un compteur de tours écarte la réponse d'une lecture dépassée : deux puces
 * touchées vite, seule la seconde s'affiche.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { discovery } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { ecouterPremierPlan } from '../../../noyau/abonnements.js';
import { useEconomie } from '../../../noyau/EconomieContexte.js';
import { ClientDecouverte } from '../api.js';
import { ajouterNouveautes } from '../vue.js';

export type EtatDecouverte =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'horsLigne' }
  | { readonly etat: 'erreur' }
  | {
      readonly etat: 'pret';
      readonly donnees: discovery.Discovery;
      /** Une relecture en cours, l'écran restant affiché. */
      readonly enCours: boolean;
      readonly suite: 'repos' | 'enCours' | 'erreur';
    };

export function useDecouverte(o: { readonly base: string; readonly language: Language }) {
  const { actif: dataSaver } = useEconomie();
  const client = useMemo(
    () => new ClientDecouverte({ base: o.base, language: o.language, dataSaver }),
    [o.base, o.language, dataSaver],
  );
  const [categorie, setCategorie] = useState<string | null>(null);
  const [etat, setEtat] = useState<EtatDecouverte>({ etat: 'chargement' });
  const tour = useRef(0);

  const lire = useCallback(() => {
    const moi = (tour.current += 1);
    setEtat((e) => (e.etat === 'pret' ? { ...e, enCours: true } : { etat: 'chargement' }));
    client.decouvrir({ categorie }).then(
      (donnees) => {
        if (moi === tour.current)
          setEtat({ etat: 'pret', donnees, enCours: false, suite: 'repos' });
      },
      (e: unknown) => {
        if (moi !== tour.current) return;
        const quoi = e instanceof Offline ? 'horsLigne' : 'erreur';
        // Déjà affichée : on garde ce qu'on a, l'échec de relecture n'efface rien.
        setEtat((avant) => (avant.etat === 'pret' ? { ...avant, enCours: false } : { etat: quoi }));
      },
    );
  }, [client, categorie]);

  useEffect(() => {
    lire();
    return () => {
      tour.current += 1;
    };
  }, [lire]);

  useEffect(() => ecouterPremierPlan(lire), [lire]);

  const suite = useCallback(() => {
    if (etat.etat !== 'pret' || etat.suite === 'enCours') return;
    const curseur = etat.donnees.nouveautes.curseurSuivant;
    if (!curseur) return;
    const moi = tour.current;
    setEtat({ ...etat, suite: 'enCours' });
    client.decouvrir({ categorie, curseur }).then(
      (page) => {
        if (moi !== tour.current) return;
        setEtat((avant) =>
          avant.etat === 'pret'
            ? {
                ...avant,
                donnees: ajouterNouveautes(avant.donnees, page.nouveautes),
                suite: 'repos',
              }
            : avant,
        );
      },
      () => {
        if (moi !== tour.current) return;
        setEtat((avant) => (avant.etat === 'pret' ? { ...avant, suite: 'erreur' } : avant));
      },
    );
  }, [client, categorie, etat]);

  return { etat, categorie, choisirCategorie: setCategorie, actualiser: lire, suite };
}

export type UseDecouverte = ReturnType<typeof useDecouverte>;
