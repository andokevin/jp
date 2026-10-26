/**
 * Une session ouverte, lue au trousseau, avec son client API.
 *
 * Trois arbres en ont besoin : les onglets (`app/(onglets)/_layout.tsx`), la
 * pile « Mon compte » (`app/compte/_layout.tsx`) et « Appareils connectés »
 * (`app/appareils.tsx`). Le même ordre partout :
 *
 *   1. le trousseau est lu ; sans session ouverte, retour à « / » ;
 *   2. le jeton est posé dans la référence que le client lit à chaque requête,
 *      et que la rotation remplace en place (F0.2) ;
 *   3. l'adresse et la présence d'un mot de passe, mémorisées hors du
 *      trousseau à l'ouverture de session, sont relues.
 *
 * Rend `null` tant que la lecture n'est pas finie : l'appelant affiche un fond
 * vide, jamais un écran qu'il faudrait retirer un instant plus tard.
 *
 * **Importe React Native** (via `client-api.ts`) : pas réexporté par
 * `noyau/index.ts`.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import type { ClientApi, JetonEnCours } from '@jp/identite';

import { baseApi } from './config.js';
import { creerClientApi, type ReferenceJeton } from './client-api.js';
import { useEconomie } from './EconomieContexte.js';
import { useLangue } from './LangueContexte.js';
import { compteLocal, etatSession, type CompteLocal } from './session.js';
import { ordinaire, secret } from './stockage.js';

const BASE = baseApi(process.env);

export interface SessionOuverte {
  readonly client: ClientApi;
  readonly jeton: ReferenceJeton;
  /** Lu à chaque requête : la rotation remplace le jeton sans reconstruire personne. */
  readonly token: () => string | null;
  readonly compte: CompteLocal | null;
}

export function useSessionOuverte(): SessionOuverte | null {
  const jeton = useRef<JetonEnCours | null>(null);
  const [compte, setCompte] = useState<CompteLocal | null>(null);
  const [pret, setPret] = useState(false);
  const { langue } = useLangue();
  // F0.9 — le client est reconstruit quand le mode change : l'en-tête suit.
  const { actif: economieDonnees } = useEconomie();
  const client = useMemo(
    () => creerClientApi({ base: BASE, langue, economieDonnees, jeton }),
    [langue, economieDonnees],
  );

  useEffect(() => {
    let vivant = true;
    void (async () => {
      const session = await etatSession(secret);
      if (!vivant) return;
      if (session.quoi !== 'ouverte') {
        router.replace('/');
        return;
      }
      jeton.current = { token: session.token, expiresAt: session.expiresAt };
      const local = await compteLocal(ordinaire);
      if (!vivant) return;
      setCompte(local);
      setPret(true);
    })();
    return () => {
      vivant = false;
    };
  }, []);

  return useMemo(
    () => (pret ? { client, jeton, token: () => jeton.current?.token ?? null, compte } : null),
    [pret, client, compte],
  );
}
