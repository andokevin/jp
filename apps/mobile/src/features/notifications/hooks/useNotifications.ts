/**
 * Lot MVP 3 — la boîte : lue à l'ouverture et au retour au premier plan.
 * Ouvrir une notification la marque lue tout de suite à l'écran, puis au
 * serveur ; un échec réseau ne bloque pas la navigation.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { notification } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { ClientNotifications } from '../api.js';

export type EtatBoite =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'pret'; readonly donnee: notification.NotificationList }
  | { readonly etat: 'erreur' }
  | { readonly etat: 'horsLigne' };

export function useNotifications(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
}) {
  const client = useMemo(
    () => new ClientNotifications({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [etat, setEtat] = useState<EtatBoite>({ etat: 'chargement' });
  const tour = useRef(0);

  const relire = useCallback(() => {
    const moi = (tour.current += 1);
    client.lister().then(
      (donnee) => moi === tour.current && setEtat({ etat: 'pret', donnee }),
      (e: unknown) =>
        moi === tour.current && setEtat({ etat: e instanceof Offline ? 'horsLigne' : 'erreur' }),
    );
  }, [client]);

  useEffect(() => {
    relire();
    const abonnement = AppState.addEventListener('change', (e) => {
      if (e === 'active') relire();
    });
    return () => {
      tour.current += 1;
      abonnement.remove();
    };
  }, [relire]);

  /** Marque lues à l'écran d'abord, puis au serveur (sans attendre). */
  const marquer = useCallback(
    (ids?: readonly string[]) => {
      setEtat((e) => {
        if (e.etat !== 'pret') return e;
        const items = e.donnee.items.map((n) =>
          !ids || ids.includes(n.id) ? { ...n, read: true } : n,
        );
        return {
          etat: 'pret',
          donnee: { items, unread: ids ? Math.max(0, e.donnee.unread - ids.length) : 0 },
        };
      });
      void client.lire(ids).catch(() => undefined);
    },
    [client],
  );

  return {
    etat,
    reessayer: () => {
      setEtat({ etat: 'chargement' });
      relire();
    },
    ouvrir: (n: notification.NotificationItem) => {
      if (!n.read) marquer([n.id]);
    },
    toutLire: () => marquer(),
  };
}

export type UseNotifications = ReturnType<typeof useNotifications>;
