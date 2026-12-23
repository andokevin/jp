/** V2-11 (F7.5) — la fiche d'une cliente, et sa note privée. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { loyalty } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { ClientFidelite } from '../api.js';

export type EtatFiche =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'erreur'; readonly horsLigne: boolean; readonly introuvable: boolean }
  | { readonly etat: 'pret'; readonly fiche: loyalty.CustomerDetail };

export function useFicheCliente(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
  readonly id: string;
}) {
  const client = useMemo(
    () => new ClientFidelite({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [etat, setEtat] = useState<EtatFiche>({ etat: 'chargement' });
  const [note, setNote] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [enregistree, setEnregistree] = useState(false);

  const lire = useCallback(() => {
    client.fiche(o.id).then(
      (fiche) => {
        setEtat({ etat: 'pret', fiche });
        setNote(fiche.note ?? '');
      },
      (e: unknown) =>
        setEtat({
          etat: 'erreur',
          horsLigne: e instanceof Offline,
          introuvable: (e as { status?: number }).status === 404,
        }),
    );
  }, [client, o.id]);
  useEffect(() => lire(), [lire]);

  const enregistrer = useCallback(async () => {
    setEnvoi(true);
    setEnregistree(false);
    try {
      const n = await client.fixerNote(o.id, note.trim() ? note : null);
      setNote(n ?? '');
      setEnregistree(true);
    } catch {
      setEnregistree(false);
    } finally {
      setEnvoi(false);
    }
  }, [client, o.id, note]);

  return {
    etat,
    lire,
    note,
    changerNote: (t: string) => {
      setNote(t);
      setEnregistree(false);
    },
    enregistrer,
    envoi,
    enregistree,
  };
}

export type UseFicheCliente = ReturnType<typeof useFicheCliente>;
