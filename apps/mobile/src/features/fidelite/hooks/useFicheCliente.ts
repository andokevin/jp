/** V2-11 (F7.5) — la fiche d'une cliente, et sa note privée. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { loyalty } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { ClientFidelite } from '../api.js';
import { montantCode } from '../vue.js';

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

  // V2-12 (F7.9) — « Envoyer un code » : montant et validité, une clé par saisie.
  const [montant, setMontant] = useState('5000');
  const [jours, setJours] = useState<7 | 30 | 90>(30);
  const [envoiCode, setEnvoiCode] = useState(false);
  const [envoye, setEnvoye] = useState<string | null>(null);
  const cle = useRef(crypto.randomUUID());
  const envoyerCode = useCallback(async () => {
    const n = montantCode(montant);
    if (n === null) return;
    setEnvoiCode(true);
    setEnvoye(null);
    try {
      const c = await client.envoyerCode(o.id, { amountAriary: n, days: jours }, cle.current);
      setEnvoye(c.code);
      cle.current = crypto.randomUUID();
      lire();
    } catch {
      setEnvoye(null);
    } finally {
      setEnvoiCode(false);
    }
  }, [client, o.id, montant, jours, lire]);

  return {
    etat,
    lire,
    code: {
      montant,
      changerMontant: (t: string) => {
        setMontant(t);
        setEnvoye(null);
        cle.current = crypto.randomUUID();
      },
      jours,
      changerJours: (j: 7 | 30 | 90) => {
        setJours(j);
        cle.current = crypto.randomUUID();
      },
      valide: montantCode(montant) !== null,
      envoi: envoiCode,
      envoye,
      envoyer: envoyerCode,
    },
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
