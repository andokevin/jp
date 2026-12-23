/** « /boutique/paliers » — V2-11 (F7.6) : mes paliers de fidélité. */
import { useRef } from 'react';
import { router } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { EcranPaliers, LIBELLES_FIDELITE, usePaliers } from '../../src/features/fidelite/index.js';
import { AvecSession } from '../../src/noyau/AvecSession.js';
import { baseApi } from '../../src/noyau/config.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Paliers() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const l = LIBELLES_FIDELITE[screenLanguage(langue)];
  const p = usePaliers({ base: BASE, language: langue, token, l });
  return <EcranPaliers l={l} p={p} surRetour={() => router.back()} />;
}
