/**
 * V2-9 — l'écran Parrainage : le résumé, « J'ai un code », le partage du code.
 * Le partage passe par la feuille du système (WhatsApp, Messenger, SMS…) :
 * le message porte le code, que l'amie tape dans « J'ai un code ».
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Share } from 'react-native';
import type { referral } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

import { ClientParrainage } from '../api.js';
import type { LibellesParrainage } from '../libelles.js';
import { codeSaisi, messageInvitation } from '../vue.js';

export type EtatParrainage =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'erreur'; readonly horsLigne: boolean }
  | { readonly etat: 'pret'; readonly resume: referral.ReferralSummary };

export function useParrainage(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
  readonly l: LibellesParrainage;
}) {
  const client = useMemo(
    () => new ClientParrainage({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [etat, setEtat] = useState<EtatParrainage>({ etat: 'chargement' });
  const [envoi, setEnvoi] = useState(false);
  /** Le refus du serveur (déjà traduit), ou le format local, ou `null`. */
  const [refus, setRefus] = useState<string | null>(null);

  const lire = useCallback(() => {
    client.lire().then(
      (resume) => setEtat({ etat: 'pret', resume }),
      (e: unknown) => setEtat({ etat: 'erreur', horsLigne: e instanceof Offline }),
    );
  }, [client]);
  useEffect(() => lire(), [lire]);

  /** Renvoie `true` si le code est accepté (le champ peut se vider). */
  const rejoindre = useCallback(
    async (brut: string): Promise<boolean> => {
      const code = codeSaisi(brut);
      if (!code) {
        setRefus(o.l.formatCode);
        return false;
      }
      setEnvoi(true);
      setRefus(null);
      try {
        setEtat({ etat: 'pret', resume: await client.rejoindre(code) });
        return true;
      } catch (e) {
        if (e instanceof Offline) setRefus(o.l.horsLigne);
        else if (e instanceof ApiRequestFailed) setRefus(e.body?.message ?? o.l.erreur);
        else setRefus(o.l.erreur);
        return false;
      } finally {
        setEnvoi(false);
      }
    },
    [client, o.l],
  );

  const partager = useCallback(
    (type: referral.ReferralType) => {
      if (etat.etat !== 'pret') return;
      const message = messageInvitation(o.l, type, etat.resume);
      if (message) void Share.share({ message }).catch(() => undefined);
    },
    [etat, o.l],
  );

  return { etat, lire, envoi, refus, rejoindre, partager };
}

export type UseParrainage = ReturnType<typeof useParrainage>;
