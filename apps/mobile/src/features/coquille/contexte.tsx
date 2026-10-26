/**
 * Le contexte des onglets — la session, les pastilles, la déconnexion.
 *
 * Monté une fois par `app/(onglets)/_layout.tsx`. Les quatre onglets et la
 * barre lisent la même valeur : une pastille relue par l'accueil est vue par
 * la barre sans second appel.
 *
 * Les pastilles sont relues au montage, au retour au premier plan, et quand un
 * onglet le demande (`recharger`, au focus). Un échec garde la valeur
 * précédente : une pastille absente le temps d'une coupure ne doit pas faire
 * croire que le panier s'est vidé.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { auth } from '@jp/contracts';
import type { Language } from '@jp/i18n';

import { ClientNotifications } from '../notifications/index.js';
import { ClientPanier } from '../panier/index.js';
import { ecouterPremierPlan } from '../../noyau/abonnements.js';
import { fermerSession } from '../../noyau/session.js';
import { secret } from '../../noyau/stockage.js';
import type { SessionOuverte } from '../../noyau/useSessionOuverte.js';

export interface Pastilles {
  readonly panier: number;
  readonly notifications: number;
}

export interface Connecte extends SessionOuverte {
  readonly pastilles: Pastilles;
  readonly recharger: () => void;
  /** Coupe la session côté serveur si le réseau le permet, efface l'appareil, retourne à « / ». */
  readonly seDeconnecter: () => Promise<void>;
}

const Contexte = createContext<Connecte | null>(null);

export function FournisseurConnecte(props: {
  readonly session: SessionOuverte;
  readonly base: string;
  readonly langue: Language;
  readonly children: ReactNode;
}) {
  const { session, base, langue } = props;
  const [pastilles, setPastilles] = useState<Pastilles>({ panier: 0, notifications: 0 });
  const enCours = useRef(false);

  const clients = useMemo(
    () => ({
      panier: new ClientPanier({ base, language: langue, token: session.token }),
      notifications: new ClientNotifications({ base, language: langue, token: session.token }),
    }),
    [base, langue, session.token],
  );

  const recharger = useCallback(() => {
    // Deux focus rapprochés ne lancent pas deux paires d'appels.
    if (enCours.current) return;
    enCours.current = true;
    void Promise.allSettled([clients.panier.lire(null), clients.notifications.lister()])
      .then(([panier, notifications]) => {
        setPastilles((avant) => ({
          panier: panier.status === 'fulfilled' ? panier.value.lineCount : avant.panier,
          notifications:
            notifications.status === 'fulfilled' ? notifications.value.unread : avant.notifications,
        }));
      })
      .finally(() => {
        enCours.current = false;
      });
  }, [clients]);

  useEffect(() => {
    recharger();
    return ecouterPremierPlan(recharger);
  }, [recharger]);

  const seDeconnecter = useCallback(async () => {
    // Le serveur d'abord, sans l'attendre au-delà d'un échec : hors ligne, la
    // session expirera seule, et les secrets doivent quitter l'appareil quoi
    // qu'il arrive (`fermerSession`).
    await session.client.appeler('POST', auth.LOGOUT_PATH).catch(() => undefined);
    await fermerSession(secret);
    session.jeton.current = null;
    router.replace('/');
  }, [session]);

  const valeur = useMemo<Connecte>(
    () => ({ ...session, pastilles, recharger, seDeconnecter }),
    [session, pastilles, recharger, seDeconnecter],
  );

  return <Contexte.Provider value={valeur}>{props.children}</Contexte.Provider>;
}

export function useConnecte(): Connecte {
  const valeur = useContext(Contexte);
  if (!valeur)
    throw new Error('useConnecte hors de FournisseurConnecte (app/(onglets)/_layout.tsx)');
  return valeur;
}
