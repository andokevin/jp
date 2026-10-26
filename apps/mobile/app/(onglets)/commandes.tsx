/**
 * L'onglet « Commandes » (`/commandes`) — F3.7, les commandes de l'acheteuse.
 * Relues à chaque retour sur l'onglet : une commande payée depuis le panier
 * doit y être sans tirer pour rafraîchir.
 */
import { useCallback, useRef } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import {
  EcranCommandes,
  LIBELLES_COMMANDE,
  useCommandes,
} from '../../src/features/commande/index.js';
import { useConnecte } from '../../src/features/coquille/index.js';
import { baseApi } from '../../src/noyau/config.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Commandes() {
  const { langue } = useLangue();
  const { token } = useConnecte();
  const commandes = useCommandes({ base: BASE, language: langue, token });
  const vu = useRef(false);
  const { relire } = commandes;
  useFocusEffect(
    useCallback(() => {
      // Le premier passage est déjà fait par `useLecture`.
      if (vu.current) relire();
      vu.current = true;
    }, [relire]),
  );
  return (
    <EcranCommandes
      l={LIBELLES_COMMANDE[screenLanguage(langue)]}
      commandes={commandes}
      surOuvrir={(id) => router.push({ pathname: '/commande/[id]', params: { id } })}
    />
  );
}
