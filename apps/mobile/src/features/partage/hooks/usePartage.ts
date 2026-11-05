/**
 * V2-8 (F7.11) — partager une cible : à l'ouverture de la feuille, le lien
 * court est demandé (avec l'aperçu du serveur) ; un appui sur un canal ouvre
 * WhatsApp, Messenger ou Facebook avec le message. Hors ligne, le lien long
 * part quand même : on ne bloque jamais un partage.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Share } from 'react-native';
import type { share } from '@jp/contracts';
import type { Language } from '@jp/i18n';

import { etatSession } from '../../../noyau/session.js';
import { secret } from '../../../noyau/stockage.js';
import { ClientPartage } from '../api.js';
import { destinations, message, type CiblePartage } from '../vue.js';

export function usePartage(o: { readonly base: string; readonly language: Language }) {
  const jeton = useRef<string | null>(null);
  const client = useMemo(
    () => new ClientPartage({ base: o.base, language: o.language, token: () => jeton.current }),
    [o.base, o.language],
  );
  const [cible, setCible] = useState<CiblePartage | null>(null);
  /** Un lien court par canal : il compte les ouvertures canal par canal. */
  const [liens, setLiens] = useState<Partial<Record<share.ShareChannel, share.ShareLink>>>({});
  const [apercu, setApercu] = useState<share.ShareLink['preview'] | null>(null);
  const [horsLigne, setHorsLigne] = useState(false);

  useEffect(() => {
    void etatSession(secret).then((s) => {
      if (s.quoi === 'ouverte') jeton.current = s.token;
    });
  }, []);

  const lienPour = useCallback(
    async (c: CiblePartage, canal: share.ShareChannel) => {
      const deja = liens[canal];
      if (deja) return deja;
      try {
        const l = await client.creer({
          targetType: c.targetType,
          targetId: c.targetId,
          channel: canal,
        });
        setLiens((x) => ({ ...x, [canal]: l }));
        setApercu(l.preview);
        setHorsLigne(false);
        return l;
      } catch {
        setHorsLigne(true);
        return null;
      }
    },
    [client, liens],
  );

  const ouvrir = useCallback(
    (c: CiblePartage) => {
      setCible(c);
      setLiens({});
      setApercu(null);
      setHorsLigne(false);
      // L'aperçu du serveur arrive avec le premier lien (celui de WhatsApp, le plus utilisé).
      void client
        .creer({ targetType: c.targetType, targetId: c.targetId, channel: 'whatsapp' })
        .then(
          (l) => {
            setLiens({ whatsapp: l });
            setApercu(l.preview);
          },
          () => setHorsLigne(true),
        );
    },
    [client],
  );

  const partager = useCallback(
    async (canal: share.ShareChannel) => {
      if (!cible) return;
      const l = await lienPour(cible, canal);
      const titre = l?.preview.title ?? cible.titre;
      const url = l?.url ?? cible.repli;
      for (const adresse of destinations(canal, titre, url)) {
        try {
          await Linking.openURL(adresse);
          setCible(null);
          return;
        } catch {
          // L'application n'est pas installée : l'adresse suivante (web).
        }
      }
      await Share.share({ message: message(titre, url) });
      setCible(null);
    },
    [cible, lienPour],
  );

  return { cible, apercu, horsLigne, ouvrir, partager, fermer: () => setCible(null) };
}

export type UsePartage = ReturnType<typeof usePartage>;
