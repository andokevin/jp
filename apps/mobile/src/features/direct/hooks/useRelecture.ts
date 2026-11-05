/**
 * V2-4a — relire à intervalle régulier, seulement quand l'application est au
 * premier plan : un téléphone en poche ne consomme ni forfait ni batterie.
 * Au retour au premier plan, une relecture part tout de suite.
 */
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

export function useRelecture(relire: () => void, periodeMs: number, actif = true): void {
  const derniere = useRef(relire);
  derniere.current = relire;
  useEffect(() => {
    if (!actif) return undefined;
    let minuteur: ReturnType<typeof setInterval> | null = null;
    const lancer = () => {
      if (minuteur) return;
      minuteur = setInterval(() => derniere.current(), periodeMs);
    };
    const arreter = () => {
      if (minuteur) clearInterval(minuteur);
      minuteur = null;
    };
    if (AppState.currentState === 'active') lancer();
    const abonnement = AppState.addEventListener('change', (etat) => {
      if (etat === 'active') {
        derniere.current();
        lancer();
      } else {
        arreter();
      }
    });
    return () => {
      arreter();
      abonnement.remove();
    };
  }, [periodeMs, actif]);
}
