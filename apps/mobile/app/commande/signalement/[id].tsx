/** « /commande/signalement/:id » — F6.3, signaler un problème ou suivre le dossier (acheteuse). */
import { useRef } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { useAjoutPhotos } from '../../../src/features/catalogue/index.js';
import { dateHeure, LIBELLES_COMMANDE } from '../../../src/features/commande/index.js';
import {
  EcranSignalement,
  LIBELLES_LITIGE,
  useSignalement,
} from '../../../src/features/litige/index.js';
import { AvecSession } from '../../../src/noyau/AvecSession.js';
import { baseApi } from '../../../src/noyau/config.js';
import { useLangue } from '../../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Signalement() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AvecSession>{(lire) => <Vue id={String(id)} lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly id: string; readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const s = useSignalement({ base: BASE, language: langue, token }, props.id);
  const photos = useAjoutPhotos(s.ajouterPhoto);
  const ecran = screenLanguage(langue);
  return (
    <EcranSignalement
      l={LIBELLES_LITIGE[ecran]}
      s={s}
      date={(iso) => dateHeure(iso, LIBELLES_COMMANDE[ecran])}
      surPhotos={() => void photos.choisir(4 - s.photos.length)}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
