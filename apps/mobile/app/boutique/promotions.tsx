/** « /boutique/promotions » — V2-10 (F7.22) : mes promotions, relues au retour sur l'écran. */
import { useCallback, useRef } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import {
  EcranPromotions,
  LIBELLES_PROMOTION,
  usePromotions,
} from '../../src/features/promotion/index.js';
import { AvecSession } from '../../src/noyau/AvecSession.js';
import { baseApi } from '../../src/noyau/config.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Promotions() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const p = usePromotions({ base: BASE, language: langue, token });
  const premier = useRef(true);
  const { lire } = p;
  useFocusEffect(
    useCallback(() => {
      if (premier.current) {
        premier.current = false;
        return;
      }
      lire();
    }, [lire]),
  );
  return (
    <EcranPromotions
      l={LIBELLES_PROMOTION[screenLanguage(langue)]}
      p={p}
      surNouvelle={() => router.push('/boutique/promotion-nouvelle')}
      surRetour={() => router.back()}
    />
  );
}
