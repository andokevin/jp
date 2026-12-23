/** « /boutique/promotion-nouvelle » — V2-10 (F7.22, R-U10) : lancer ou programmer une promotion. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { useCatalogue } from '../../src/features/catalogue/index.js';
import { ClientFidelite } from '../../src/features/fidelite/index.js';
import {
  EcranNouvellePromotion,
  LIBELLES_PROMOTION,
  useNouvellePromotion,
  type ArticleChoisissable,
} from '../../src/features/promotion/index.js';
import { AvecSession } from '../../src/noyau/AvecSession.js';
import { baseApi } from '../../src/noyau/config.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function NouvellePromotion() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const l = LIBELLES_PROMOTION[screenLanguage(langue)];
  const n = useNouvellePromotion({ base: BASE, language: langue, token, l });
  const { client } = useCatalogue();
  // La première page de mes articles, pour une sélection.
  const [articles, setArticles] = useState<readonly ArticleChoisissable[] | null>(null);
  const [horsLigne, setHorsLigne] = useState(false);
  // V2-12 (F7.24) — mes paliers, si la fidélisation est active.
  const fidelite = useMemo(
    () => new ClientFidelite({ base: BASE, language: langue, token }),
    [langue, token],
  );
  const [paliers, setPaliers] = useState<readonly { id: string; name: string }[]>([]);
  useEffect(() => {
    fidelite.paliers().then(
      (t) => setPaliers(t.enabled ? t.tiers : []),
      () => setPaliers([]),
    );
  }, [fidelite]);
  useEffect(() => {
    client.lister().then(
      (p) => setArticles(p.elements.filter((a) => a.status !== 'draft')),
      () => setHorsLigne(true),
    );
  }, [client]);
  return (
    <EcranNouvellePromotion
      l={l}
      n={n}
      articles={articles}
      horsLigne={horsLigne}
      paliers={paliers}
      surLancee={() => router.back()}
      surRetour={() => router.back()}
    />
  );
}
