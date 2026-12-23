/**
 * F1.11 — les adaptateurs mobiles de la vitrine : le client public, la
 * vitrine (en-tête + grille paginée), un onglet chargé au premier appui,
 * la fiche publique.
 *
 * Même règle que le catalogue : seule la réponse de la DERNIÈRE lecture
 * écrit l'état (un « Réessayer » ne se fait pas écraser par une réponse
 * lente d'avant).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Page, storefront } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

import { useEconomie } from '../../../noyau/EconomieContexte.js';
import { etatSession } from '../../../noyau/session.js';
import { secret } from '../../../noyau/stockage.js';
import { ClientVitrine } from '../api.js';
import { ajouterPage, MEMOIRE, MEMOIRE_FICHES } from '../vue.js';

export function useClientVitrine(base: string, language: Language): ClientVitrine {
  const dataSaver = useEconomie().actif;
  return useMemo(
    () => new ClientVitrine({ base, language, dataSaver }),
    [base, language, dataSaver],
  );
}

/**
 * V2-12 (F7.24) — le client de la FICHE : connectée, elle porte son prix de
 * palier. La session est lue après le premier rendu ; le client change alors
 * et la fiche se relit une fois, avec le jeton. Les autres écrans publics
 * gardent `useClientVitrine` (aucun jeton, aucune seconde lecture).
 */
export function useClientFiche(base: string, language: Language): ClientVitrine {
  const dataSaver = useEconomie().actif;
  const [jeton, setJeton] = useState<string | null>(null);
  useEffect(() => {
    let vivant = true;
    void etatSession(secret).then((s) => {
      if (vivant && s.quoi === 'ouverte') setJeton(s.token);
    });
    return () => {
      vivant = false;
    };
  }, []);
  return useMemo(
    () => new ClientVitrine({ base, language, dataSaver, jetonFiche: () => jeton }),
    [base, language, dataSaver, jeton],
  );
}

/** Les états d'un écran public : les quatre du design, plus « introuvable » (404). */
export type Lecture<T> =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'pret'; readonly donnee: T; readonly perimee: boolean }
  | { readonly etat: 'erreur' }
  | { readonly etat: 'horsLigne' }
  | { readonly etat: 'introuvable' };

const echec = (e: unknown): 'horsLigne' | 'introuvable' | 'erreur' =>
  e instanceof Offline
    ? 'horsLigne'
    : e instanceof ApiRequestFailed && e.status === 404
      ? 'introuvable'
      : 'erreur';

/**
 * La vitrine : l'en-tête et la grille, qui s'allonge page après page.
 * Hors ligne, la dernière vitrine lue de cette boutique (`perimee: true`).
 */
export function useVitrine(client: ClientVitrine, ref: string) {
  const [lecture, setLecture] = useState<Lecture<storefront.StorefrontHeader>>({
    etat: 'chargement',
  });
  const [tuiles, setTuiles] = useState<readonly storefront.StorefrontTile[]>([]);
  /** V2-10 (F7.22) — les promotions boutique en cours, annoncées en tête. */
  const [promotions, setPromotions] = useState<storefront.Storefront['promotions']>([]);
  const [suivant, setSuivant] = useState<string | null>(null);
  const [enSuite, setEnSuite] = useState(false);
  const [erreurSuite, setErreurSuite] = useState(false);
  const tour = useRef(0);
  // Revue — le garde « une page à la fois » est une référence, lue et posée
  // de façon synchrone : `onEndReached` peut tirer deux fois avant que React
  // ait redessiné, et un état lu par les deux appels serait encore faux.
  const enVol = useRef(false);

  const recharger = useCallback(() => {
    const moi = (tour.current += 1);
    setLecture({ etat: 'chargement' });
    client.vitrine(ref).then(
      (v) => {
        if (moi !== tour.current) return;
        MEMOIRE.garder(ref, v);
        setLecture({ etat: 'pret', donnee: v.header, perimee: false });
        setTuiles(v.articles.elements);
        setPromotions(v.promotions);
        setSuivant(v.articles.curseurSuivant);
      },
      (e: unknown) => {
        if (moi !== tour.current) return;
        const quoi = echec(e);
        const ancienne = quoi === 'horsLigne' ? MEMOIRE.retrouver(ref) : null;
        if (ancienne) {
          setLecture({ etat: 'pret', donnee: ancienne.header, perimee: true });
          setTuiles(ancienne.articles.elements);
          setPromotions(ancienne.promotions);
          // Pas de page suivante hors ligne : elle échouerait.
          setSuivant(null);
        } else {
          setLecture({ etat: quoi });
        }
      },
    );
  }, [client, ref]);
  useEffect(recharger, [recharger]);

  /**
   * La page suivante, en fin de défilement. Une à la fois. Revue : un échec
   * est MONTRÉ (« Réessayer » en pied de liste) — `onEndReached` ne se
   * redéclenche que si la hauteur change, un échec silencieux bloquerait la
   * grille.
   */
  const suite = useCallback(() => {
    if (!suivant || enVol.current) return;
    const moi = tour.current;
    enVol.current = true;
    setEnSuite(true);
    setErreurSuite(false);
    client
      .articles(ref, suivant)
      .then(
        (p) => {
          if (moi !== tour.current) return;
          setTuiles((deja) => ajouterPage(deja, p.elements));
          setSuivant(p.curseurSuivant);
        },
        () => moi === tour.current && setErreurSuite(true),
      )
      .finally(() => {
        enVol.current = false;
        setEnSuite(false);
      });
  }, [client, ref, suivant]);

  return {
    lecture,
    tuiles,
    promotions,
    aUneSuite: suivant !== null,
    enSuite,
    erreurSuite,
    suite,
    recharger,
  };
}

/**
 * Un onglet paginé, chargé au PREMIER appui seulement (design §7 : pas
 * quatre requêtes à l'ouverture sur un réseau lent). Ensuite gardé.
 */
export function useOnglet<T extends { readonly id: string }>(
  actif: boolean,
  charger: (curseur?: string) => Promise<Page<T>>,
) {
  const [lecture, setLecture] = useState<Lecture<readonly T[]> | null>(null);
  const [suivant, setSuivant] = useState<string | null>(null);
  const [erreurSuite, setErreurSuite] = useState(false);
  const tour = useRef(0);
  const enVol = useRef(false);

  const recharger = useCallback(() => {
    const moi = (tour.current += 1);
    setLecture({ etat: 'chargement' });
    setErreurSuite(false);
    charger().then(
      (p) => {
        if (moi !== tour.current) return;
        setLecture({ etat: 'pret', donnee: p.elements, perimee: false });
        setSuivant(p.curseurSuivant);
      },
      (e: unknown) => moi === tour.current && setLecture({ etat: echec(e) }),
    );
  }, [charger]);

  useEffect(() => {
    if (actif && lecture === null) recharger();
  }, [actif, lecture, recharger]);

  /** Même garde synchrone, même échec montré que la grille (revue). */
  const suite = useCallback(() => {
    if (!suivant || enVol.current || lecture?.etat !== 'pret') return;
    const moi = tour.current;
    enVol.current = true;
    setErreurSuite(false);
    charger(suivant)
      .then(
        (p) => {
          if (moi !== tour.current) return;
          setLecture((l) =>
            l?.etat === 'pret'
              ? { etat: 'pret', donnee: ajouterPage(l.donnee, p.elements), perimee: false }
              : l,
          );
          setSuivant(p.curseurSuivant);
        },
        () => moi === tour.current && setErreurSuite(true),
      )
      .finally(() => {
        enVol.current = false;
      });
  }, [charger, suivant, lecture?.etat]);

  return {
    lecture: lecture ?? ({ etat: 'chargement' } as const),
    erreurSuite,
    suite,
    recharger,
  };
}

/** La fiche publique d'un article ; hors ligne, la dernière lue (revue, design §4). */
export function useFiche(client: ClientVitrine, id: string) {
  const [lecture, setLecture] = useState<Lecture<storefront.ArticlePublic>>({ etat: 'chargement' });
  const tour = useRef(0);
  const recharger = useCallback(() => {
    const moi = (tour.current += 1);
    setLecture({ etat: 'chargement' });
    client.fiche(id).then(
      (f) => {
        if (moi !== tour.current) return;
        MEMOIRE_FICHES.garder(f);
        setLecture({ etat: 'pret', donnee: f, perimee: false });
      },
      (e: unknown) => {
        if (moi !== tour.current) return;
        const quoi = echec(e);
        const ancienne = quoi === 'horsLigne' ? MEMOIRE_FICHES.retrouver(id) : null;
        setLecture(ancienne ? { etat: 'pret', donnee: ancienne, perimee: true } : { etat: quoi });
      },
    );
  }, [client, id]);
  useEffect(recharger, [recharger]);

  /**
   * Revue F1.15 — relire SANS repasser par « chargement » : après une
   * rupture, la feuille d'achat reste montée au-dessus de la fiche (elle en
   * dépend) ; un écran de chargement la démonterait et effacerait son étape.
   * Un échec garde l'ancienne fiche.
   */
  const rafraichir = useCallback(() => {
    const moi = (tour.current += 1);
    client.fiche(id).then(
      (f) => {
        if (moi !== tour.current) return;
        MEMOIRE_FICHES.garder(f);
        setLecture({ etat: 'pret', donnee: f, perimee: false });
      },
      () => undefined,
    );
  }, [client, id]);
  return { lecture, recharger, rafraichir };
}
