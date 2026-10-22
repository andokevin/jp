/**
 * F6.3 / F6.4 — le signalement d'une commande : le dossier lu (ou aucun),
 * le formulaire d'ouverture (motif, description, photos) et le fil (message,
 * proposition, « C'est réglé »). Les photos partent une à une avant leur
 * message ; chaque écriture porte sa clé (`useEnvoiUnique`).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { dispute } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import { ClientLitige } from '../api.js';
import { saisieOuverture } from '../vue.js';

export type EtatDossier =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'pret'; readonly dossier: dispute.Dispute | null }
  | { readonly etat: 'erreur' }
  | { readonly etat: 'horsLigne' };

/** Une photo choisie : son aperçu local, puis son identifiant une fois envoyée. */
interface Photo {
  readonly apercu: string;
}

export function useSignalement(
  o: { readonly base: string; readonly language: Language; readonly token: () => string | null },
  orderId: string,
) {
  const client = useMemo(
    () => new ClientLitige({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [etat, setEtat] = useState<EtatDossier>({ etat: 'chargement' });
  const [motif, setMotif] = useState<dispute.DisputeReason | null>(null);
  const [description, setDescription] = useState('');
  const [brouillon, setBrouillon] = useState('');
  const [photos, setPhotos] = useState<readonly Photo[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);
  const envoyer = useEnvoiUnique();
  const tour = useRef(0);

  const relire = useCallback(() => {
    const moi = (tour.current += 1);
    client.lire(orderId).then(
      (dossier) => moi === tour.current && setEtat({ etat: 'pret', dossier }),
      (e: unknown) =>
        moi === tour.current && setEtat({ etat: e instanceof Offline ? 'horsLigne' : 'erreur' }),
    );
  }, [client, orderId]);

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

  /** Les photos choisies, envoyées une à une ; rend leurs identifiants. */
  const envoyerPhotos = useCallback(async (): Promise<string[]> => {
    const ids: string[] = [];
    for (const p of photos) {
      const octets = await (await fetch(p.apercu)).blob();
      const r = await envoyer({ photo: p.apercu }, (cle) =>
        client.envoyerPhoto(octets, 'image/jpeg', cle),
      );
      ids.push(r.id);
    }
    return ids;
  }, [client, envoyer, photos]);

  const executer = useCallback(async (geste: () => Promise<dispute.Dispute>, apres: () => void) => {
    setEnCours(true);
    setErreur(null);
    try {
      const dossier = await geste();
      setEtat({ etat: 'pret', dossier });
      apres();
    } catch (e) {
      setErreur(e);
    } finally {
      setEnCours(false);
    }
  }, []);

  const ouvrir = useCallback(
    () =>
      executer(
        async () => {
          const ids = await envoyerPhotos();
          const saisie = saisieOuverture(motif, description, ids);
          if (!saisie) throw new Error('saisie incomplète');
          return envoyer({ orderId, ...saisie }, (cle) => client.ouvrir(orderId, saisie, cle));
        },
        () => {
          setPhotos([]);
          setDescription('');
        },
      ),
    [client, description, envoyer, envoyerPhotos, executer, motif, orderId],
  );

  const ecrire = useCallback(
    (id: string, proposition: boolean) => {
      const text = brouillon.trim();
      if (!text) return Promise.resolve();
      return executer(
        async () => {
          const photoIds = await envoyerPhotos();
          const saisie = { text, photoIds, proposition };
          return envoyer({ id, ...saisie }, (cle) => client.ecrire(id, saisie, cle));
        },
        () => {
          setBrouillon('');
          setPhotos([]);
        },
      );
    },
    [brouillon, client, envoyer, envoyerPhotos, executer],
  );

  const resoudre = useCallback(
    (id: string) =>
      executer(
        () => envoyer({ id, resoudre: true }, (cle) => client.resoudre(id, cle)),
        () => undefined,
      ),
    [client, envoyer, executer],
  );

  return {
    etat,
    reessayer: () => {
      setEtat({ etat: 'chargement' });
      relire();
    },
    motif,
    choisirMotif: setMotif,
    description,
    saisirDescription: setDescription,
    brouillon,
    saisirBrouillon: setBrouillon,
    photos: photos.map((p) => p.apercu),
    ajouterPhoto: (apercu: string) => setPhotos((x) => (x.length >= 4 ? x : [...x, { apercu }])),
    retirerPhoto: (apercu: string) => setPhotos((x) => x.filter((p) => p.apercu !== apercu)),
    enCours,
    erreur,
    ouvrir,
    ecrire,
    resoudre,
  };
}

export type UseSignalement = ReturnType<typeof useSignalement>;
