/** « /boutique/clientes/:id » — V2-11 (F7.5) : la fiche d'une cliente et ma note privée. */
import { useRef } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import type { order } from '@jp/contracts';
import { screenLanguage } from '@jp/identite';

import { LIBELLES_COMMANDE } from '../../../src/features/commande/index.js';
import {
  EcranFicheCliente,
  LIBELLES_FIDELITE,
  useFicheCliente,
} from '../../../src/features/fidelite/index.js';
import { AvecSession } from '../../../src/noyau/AvecSession.js';
import { baseApi } from '../../../src/noyau/config.js';
import { useLangue } from '../../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function FicheCliente() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { langue } = useLangue();
  const ecran = screenLanguage(langue);
  const token = useRef(props.lireJeton).current;
  const f = useFicheCliente({ base: BASE, language: langue, token, id: String(id) });
  const statuts = LIBELLES_COMMANDE[ecran].statuts;
  return (
    <EcranFicheCliente
      l={LIBELLES_FIDELITE[ecran]}
      f={f}
      statut={(s) => statuts[s as order.OrderStatus] ?? s}
      surRetour={() => router.back()}
    />
  );
}
