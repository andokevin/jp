/**
 * Lot B — la découverte : la lecture, la catégorie choisie, la page suivante.
 * V2-1 — la recherche, les filtres, le tri, les recherches récentes.
 *
 * Quatre états, comme chaque écran (design system §8.1) : chargement, prêt,
 * hors ligne, erreur. Une fois prêt, une nouvelle lecture (catégorie ou filtre
 * changé, retour au premier plan, « tirer pour actualiser ») **garde l'écran
 * affiché** avec `enCours` : les puces ne disparaissent pas sous le doigt.
 *
 * Le texte tapé attend 350 ms de silence avant de partir : une recherche par
 * mot, pas par lettre — sur un forfait payé au mégaoctet, ça compte.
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
import { CLES } from '../../../noyau/magasin.js';
import { ordinaire } from '../../../noyau/stockage.js';
import { ClientDecouverte } from '../api.js';
import {
  ajouterNouveautes,
  ajouterRecente,
  FILTRES_VIDES,
  lireRecentes,
  type Filtres,
} from '../vue.js';

/** Le silence attendu après la dernière lettre tapée. */
export const ATTENTE_FRAPPE_MS = 350;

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
  /** Ce qui part au serveur ; `saisie` est le texte du champ, envoyé après le silence. */
  const [filtres, setFiltres] = useState<Filtres>(FILTRES_VIDES);
  const [saisie, setSaisie] = useState('');
  const [recentes, setRecentes] = useState<readonly string[]>([]);
  const [etat, setEtat] = useState<EtatDecouverte>({ etat: 'chargement' });
  const tour = useRef(0);

  useEffect(() => {
    void ordinaire.lire(CLES.recherchesRecentes).then((b) => setRecentes(lireRecentes(b)));
  }, []);

  // Le texte part après le silence ; un champ vidé part tout de suite.
  useEffect(() => {
    if (saisie.trim() === filtres.texte.trim()) return undefined;
    const t = setTimeout(
      () => setFiltres((f) => ({ ...f, texte: saisie })),
      saisie.trim() ? ATTENTE_FRAPPE_MS : 0,
    );
    return () => clearTimeout(t);
  }, [saisie, filtres.texte]);

  const lire = useCallback(() => {
    const moi = (tour.current += 1);
    setEtat((e) => (e.etat === 'pret' ? { ...e, enCours: true } : { etat: 'chargement' }));
    client.decouvrir({ categorie, filtres }).then(
      (donnees) => {
        if (moi === tour.current) {
          setEtat({ etat: 'pret', donnees, enCours: false, suite: 'repos' });
        }
      },
      (e: unknown) => {
        if (moi !== tour.current) return;
        const quoi = e instanceof Offline ? 'horsLigne' : 'erreur';
        // Déjà affichée : on garde ce qu'on a, l'échec de relecture n'efface rien.
        setEtat((avant) => (avant.etat === 'pret' ? { ...avant, enCours: false } : { etat: quoi }));
      },
    );
  }, [client, categorie, filtres]);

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
    client.decouvrir({ categorie, filtres, curseur }).then(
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
  }, [client, categorie, filtres, etat]);

  /** « Rechercher » au clavier, ou une recherche récente touchée : part tout de suite, et se retient. */
  const valider = useCallback((texte: string) => {
    setSaisie(texte);
    setFiltres((f) => ({ ...f, texte }));
    setRecentes((avant) => {
      const apres = ajouterRecente(avant, texte);
      if (apres !== avant) void ordinaire.ecrire(CLES.recherchesRecentes, JSON.stringify(apres));
      return apres;
    });
  }, []);

  const oublierRecentes = useCallback(() => {
    setRecentes([]);
    void ordinaire.ecrire(CLES.recherchesRecentes, '[]');
  }, []);

  /** La feuille « Filtres » validée : tout sauf le texte, qui a son champ. */
  const appliquer = useCallback((f: Omit<Filtres, 'texte'>) => {
    setFiltres((avant) => ({ ...f, texte: avant.texte }));
  }, []);

  const toutEffacer = useCallback(() => {
    setSaisie('');
    setFiltres(FILTRES_VIDES);
  }, []);

  return {
    etat,
    categorie,
    choisirCategorie: setCategorie,
    filtres,
    saisie,
    saisir: setSaisie,
    valider,
    recentes,
    oublierRecentes,
    appliquer,
    toutEffacer,
    actualiser: lire,
    suite,
  };
}

export type UseDecouverte = ReturnType<typeof useDecouverte>;
