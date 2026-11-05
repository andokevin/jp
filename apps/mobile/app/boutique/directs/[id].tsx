/** « /boutique/directs/:id » — V2-4a (F2.14) : le panneau du direct. */
import { useRef } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { screenLanguage } from '@jp/identite';
import { ariary, formatBare } from '@jp/money';

import { useBoutique, useCatalogue } from '../../../src/features/catalogue/index.js';
import {
  EcranPanneauDirect,
  LIBELLES_DIRECT,
  useDirectBoutique,
} from '../../../src/features/direct/index.js';
import { AvecSession } from '../../../src/noyau/AvecSession.js';
import { baseApi } from '../../../src/noyau/config.js';
import { useLangue } from '../../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function PanneauDirect() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const panneau = useDirectBoutique({ base: BASE, language: langue, token, id: String(id) });
  const boutique = useBoutique(useCatalogue().client);
  return (
    <EcranPanneauDirect
      l={LIBELLES_DIRECT[screenLanguage(langue)]}
      panneau={panneau}
      boutique={boutique.etat.etat === 'pret' ? (boutique.etat.donnee?.name ?? '') : ''}
      montant={(n) => formatBare(ariary(n))}
      surRetour={() => router.back()}
    />
  );
}
