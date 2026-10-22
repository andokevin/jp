/**
 * F1.1 — le client du catalogue, monté une fois par la pile `/boutique` et lu
 * par ses écrans. Même forme que `FournisseurCompte` (F0.11).
 */
import { createContext, useContext, useMemo, useRef, type ReactNode } from 'react';
import type { Language } from '@jp/i18n';
import { screenLanguage, type ScreenLanguage } from '@jp/identite';

import type { ClientCatalogue } from './api.js';
import { useClientCatalogue } from './hooks/useCatalogue.js';
import { LIBELLES_ARTICLE, type LibellesArticle } from './libelles.js';

interface Contexte {
  readonly client: ClientCatalogue;
  readonly l: LibellesArticle;
  /** La langue de l'écran. */
  readonly langue: ScreenLanguage;
  /** F3.5 — de quoi monter le client d'un autre domaine (livraison) dans la pile. */
  readonly acces: {
    readonly base: string;
    readonly language: Language;
    readonly token: () => string | null;
  };
}

const CONTEXTE = createContext<Contexte | null>(null);

export function FournisseurCatalogue(props: {
  readonly base: string;
  readonly language: Language;
  /** Relu à chaque requête : le jeton peut tourner pendant que la pile est ouverte. */
  readonly token: () => string | null;
  readonly children: ReactNode;
}) {
  // Une fonction STABLE : le client n'est pas reconstruit à chaque rendu.
  const lecteur = useRef(props.token);
  lecteur.current = props.token;
  const token = useRef(() => lecteur.current()).current;
  const client = useClientCatalogue({ base: props.base, language: props.language, token });
  const langue = screenLanguage(props.language);
  const l = LIBELLES_ARTICLE[langue];
  const acces = useMemo(
    () => ({ base: props.base, language: props.language, token }),
    [props.base, props.language, token],
  );
  return (
    <CONTEXTE.Provider value={{ client, l, langue, acces }}>{props.children}</CONTEXTE.Provider>
  );
}

export function useCatalogue(): Contexte {
  const c = useContext(CONTEXTE);
  if (!c) throw new Error('useCatalogue() hors de <FournisseurCatalogue>.');
  return c;
}
