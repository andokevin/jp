/**
 * Un seul état de compte pour les quatre écrans et le bandeau — F0.11
 *
 * **Pourquoi un contexte, et pas un hook par écran.** A, B, C et D sont quatre
 * routes d'`expo-router` ; si chacune appelait `useCompte`, chacune ferait son
 * `GET /moi/compte` et tiendrait sa copie. Le 202 de C ne serait pas vu par D,
 * la réactivation du bandeau ne changerait pas la pastille de A. Le fournisseur
 * est monté UNE fois, par le `_layout` de la pile `compte/`, et les écrans le
 * lisent.
 */
import { createContext, useCallback, useContext, useRef, type ReactNode } from 'react';
import { screenLanguage, type ClientApi, type ScreenLanguage, type UseAccount } from '@jp/identite';
import type { Language } from '@jp/i18n';

import { ordinaire } from '../../noyau/stockage.js';
import { useCompte } from './hooks/useCompte.js';

export interface ValeurCompte {
  readonly compte: UseAccount;
  readonly language: ScreenLanguage;
  /**
   * Le client F0.2, pour la preuve d'identité *(RG-12)* que la suppression
   * monte sur un 403 : `useReverify` passe par lui, rotation comprise.
   */
  readonly client: ClientApi;
  /** L'adresse du compte, mémorisée par F0.2. `null` : la preuve ne peut pas s'ouvrir. */
  readonly email: string | null;
  /** Un compte ouvert par code n'a pas de mot de passe : la preuve propose alors le code. */
  readonly aUnMotDePasse: boolean;
}

const Contexte = createContext<ValeurCompte | null>(null);

export function FournisseurCompte(props: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
  readonly client: ClientApi;
  readonly email: string | null;
  readonly aUnMotDePasse: boolean;
  readonly children: ReactNode;
}) {
  const language = screenLanguage(props.language);
  // `ordinaire` et non `secret` : l'économie de données n'est pas un secret.
  // Le jeton est rendu par une fonction STABLE. Les appelants écrivent
  // `token={() => jeton.current}` en ligne — une fonction neuve à chaque rendu ;
  // passée telle quelle, elle reconstruirait le client, donc relancerait le
  // chargement, donc un rendu : une boucle. On garde la dernière reçue dans une
  // référence, et on en rend une seule, qui la rappelle.
  const dernierJeton = useRef(props.token);
  dernierJeton.current = props.token;
  const token = useCallback(() => dernierJeton.current(), []);
  const compte = useCompte({ base: props.base, language, token, magasin: ordinaire });
  // Pas de `useMemo` : `compte` est un objet neuf à chaque rendu du hook (son
  // état a changé, c'est pour ça qu'on rend), le mémoriser ne gagnerait rien.
  return (
    <Contexte.Provider
      value={{
        compte,
        language,
        client: props.client,
        email: props.email,
        aUnMotDePasse: props.aUnMotDePasse,
      }}
    >
      {props.children}
    </Contexte.Provider>
  );
}

/** Lève si un écran de compte est rendu hors de sa pile : une erreur de câblage, pas un état. */
export function useContexteCompte(): ValeurCompte {
  const valeur = useContext(Contexte);
  if (valeur === null) throw new Error('Écran de compte rendu hors de <FournisseurCompte>.');
  return valeur;
}
