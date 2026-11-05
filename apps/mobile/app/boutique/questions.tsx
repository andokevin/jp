/** « /boutique/questions » — V2-6 (F1.20) : les questions des clientes sur mes fiches. */
import { useRef } from 'react';
import { router } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import {
  EcranQuestionsBoutique,
  LIBELLES_QUESTIONS,
  useQuestionsBoutique,
} from '../../src/features/questions/index.js';
import { AvecSession } from '../../src/noyau/AvecSession.js';
import { baseApi } from '../../src/noyau/config.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function QuestionsBoutique() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const q = useQuestionsBoutique({ base: BASE, language: langue, token });
  return (
    <EcranQuestionsBoutique
      l={LIBELLES_QUESTIONS[screenLanguage(langue)]}
      q={q}
      surArticle={(id) => router.push({ pathname: '/boutique/[id]', params: { id } })}
      surRetour={() => router.back()}
    />
  );
}
