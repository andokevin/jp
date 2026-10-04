/**
 * Le hook du profil acheteur — F0.5
 *
 * Comme `useAccount` : `react` sans moteur de rendu, les règles dans
 * `profile-flow.ts`. Ce fichier n'ajoute que le réseau : charger, enregistrer,
 * écouter la connexion.
 *
 * **Le numéro de génération** : une lecture partie AVANT un enregistrement et
 * revenue APRÈS porte l'ancien profil. Sur un réseau lent, elle réafficherait
 * ce que la personne vient de remplacer. Chaque enregistrement incrémente le
 * numéro ; une lecture qui ne le retrouve pas est jetée.
 */
import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { profile } from '@jp/contracts';

import type { NetworkSubscription } from './hook.js';
import type { ProfileClient } from './profile-api.js';
import {
  initialProfileState,
  profileFailureOf,
  reduceProfile,
  submittable,
  type BudgetRange,
  type MeasureKey,
  type ProfileState,
} from './profile-flow.js';

export interface ProfileOptions {
  readonly client: Pick<ProfileClient, 'status' | 'save'>;
  readonly subscribeNetwork?: NetworkSubscription;
}

export interface UseProfile {
  readonly state: ProfileState;
  readonly reload: () => Promise<void>;
  readonly pickSize: (line: 'tailleHaut' | 'tailleBas', band: profile.SizeBand) => void;
  readonly pickShoe: (size: number) => void;
  readonly pickMorphology: (value: profile.Morphology) => void;
  readonly pickBudget: (range: BudgetRange) => void;
  readonly toggleStyle: (style: profile.Style) => void;
  readonly toggleColor: (color: profile.Color) => void;
  readonly typeMeasure: (key: MeasureKey, text: string) => void;
  readonly blurMeasure: (key: MeasureKey) => void;
  /** Rien ne part si une mesure est fausse : l'état le dit, l'écran défile. */
  readonly save: () => Promise<void>;
  readonly readNotice: () => void;
}

export function useProfile(options: ProfileOptions): UseProfile {
  const [state, dispatch] = useReducer(reduceProfile, initialProfileState);

  // Les options dans une référence : l'appelant construit souvent le client en
  // ligne, un objet neuf par rendu ; en dépendre relancerait le chargement.
  const opts = useRef(options);
  opts.current = options;

  // L'état courant, lu par `save` : un rappel créé une fois voit ainsi le
  // brouillon d'aujourd'hui.
  const courant = useRef(state);
  courant.current = state;

  const vivant = useRef(true);
  useEffect(() => {
    vivant.current = true;
    return () => {
      vivant.current = false;
    };
  }, []);

  const generation = useRef(0);

  const reload = useCallback(async () => {
    const partie = generation.current;
    dispatch({ type: 'load-start' });
    try {
      const response = await opts.current.client.status();
      if (!vivant.current) return;
      dispatch(
        partie === generation.current ? { type: 'load-ok', response } : { type: 'load-dropped' },
      );
    } catch (e) {
      if (vivant.current) dispatch({ type: 'load-failed', failure: profileFailureOf(e) });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const abonner = opts.current.subscribeNetwork;
    if (!abonner) return undefined;
    // L'abonnement émet l'état courant dès l'inscription : sans ce drapeau,
    // chaque ouverture ferait deux `GET`.
    let etaitHorsLigne = false;
    return abonner({
      onOffline: () => {
        etaitHorsLigne = true;
        dispatch({ type: 'offline' });
      },
      onOnline: () => {
        dispatch({ type: 'online' });
        if (etaitHorsLigne) void reload();
        etaitHorsLigne = false;
      },
    });
  }, [reload]);

  const save = useCallback(async () => {
    const s = courant.current;
    if (s.saving || s.server === null) return;
    const { profil, invalid } = submittable(s);
    if (invalid.length > 0) {
      dispatch({ type: 'save-blocked' });
      return;
    }
    generation.current += 1;
    dispatch({ type: 'save-start' });
    try {
      const response = await opts.current.client.save(profil);
      if (vivant.current) dispatch({ type: 'saved', response });
    } catch (e) {
      if (vivant.current) dispatch({ type: 'save-failed', failure: profileFailureOf(e) });
    }
  }, []);

  return {
    state,
    reload,
    pickSize: useCallback((line, band) => dispatch({ type: 'pick-size', line, band }), []),
    pickShoe: useCallback((size) => dispatch({ type: 'pick-shoe', size }), []),
    pickMorphology: useCallback((value) => dispatch({ type: 'pick-morphology', value }), []),
    pickBudget: useCallback((range) => dispatch({ type: 'pick-budget', range }), []),
    toggleStyle: useCallback((style) => dispatch({ type: 'toggle-style', style }), []),
    toggleColor: useCallback((color) => dispatch({ type: 'toggle-color', color }), []),
    typeMeasure: useCallback((key, text) => dispatch({ type: 'type-measure', key, text }), []),
    blurMeasure: useCallback((key) => dispatch({ type: 'blur-measure', key }), []),
    save,
    readNotice: useCallback(() => dispatch({ type: 'notice-read' }), []),
  };
}
