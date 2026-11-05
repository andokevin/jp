/** « /boutique/directs/nouveau » — V2-4a (F2.1) : préparer un direct. */
import { useMemo, useRef } from 'react';
import { router } from 'expo-router';
import type { live } from '@jp/contracts';
import { screenLanguage } from '@jp/identite';

import { useCatalogue, useMesArticles } from '../../../src/features/catalogue/index.js';
import { formaterPrix } from '../../../src/features/catalogue/formulaire.js';
import {
  ClientDirect,
  EcranPreparerDirect,
  LIBELLES_DIRECT,
} from '../../../src/features/direct/index.js';
import { AvecSession } from '../../../src/noyau/AvecSession.js';
import { baseApi } from '../../../src/noyau/config.js';
import { useLangue } from '../../../src/noyau/LangueContexte.js';
import { useEnvoiUnique } from '../../../src/noyau/useEnvoiUnique.js';

const BASE = baseApi(process.env);

export default function NouveauDirect() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const client = useMemo(
    () => new ClientDirect({ base: BASE, language: langue, token }),
    [langue, token],
  );
  const catalogue = useCatalogue();
  const articles = useMesArticles(catalogue.client);
  const unique = useEnvoiUnique();
  return (
    <EcranPreparerDirect
      l={LIBELLES_DIRECT[screenLanguage(langue)]}
      articles={articles.etat.etat === 'pret' ? articles.etat.donnee.elements : null}
      prix={formaterPrix}
      surCreer={async (saisie: live.LiveCreate) => {
        const d = await unique(saisie, (cle) => client.creer(saisie, cle));
        router.replace({ pathname: '/boutique/directs/[id]', params: { id: d.id } });
      }}
      surRetour={() => router.back()}
    />
  );
}
