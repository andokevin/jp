/**
 * La route « /profil » — le profil acheteur, F0.5
 *
 * Même lecture du trousseau que `app/verification.tsx` : le jeton est lu une
 * fois, puis rendu par une fonction **stable** que le client rappelle à chaque
 * requête. Stable, parce que `useProfil` reconstruit son client quand le
 * jeton change d'identité — une fonction neuve par rendu relancerait le
 * chargement à chaque rendu.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { getLocales } from 'expo-localization';
import { screenLanguage } from '@jp/identite';
import type { Language } from '@jp/i18n';

import { EcranProfil, useProfil } from '../src/features/profil/index.js';
import { PALETTE } from '../src/composants/theme.js';
import { baseApi } from '../src/noyau/config.js';
import { langueDepuisEtiquettes } from '../src/noyau/langue.js';
import { etatSession } from '../src/noyau/session.js';
import { ordinaire, secret } from '../src/noyau/stockage.js';

const BASE = baseApi(process.env);

export default function Profil() {
  const jeton = useRef<string | null>(null);
  const [pret, setPret] = useState(false);
  const langue = useMemo(() => langueDepuisEtiquettes(getLocales().map((l) => l.languageTag)), []);

  useEffect(() => {
    let vivant = true;
    void etatSession(secret).then((session) => {
      if (!vivant) return;
      if (session.quoi !== 'ouverte') {
        // Pas de session : pas de profil. La racine sait ouvrir la connexion.
        router.replace('/');
        return;
      }
      jeton.current = session.token;
      setPret(true);
    });
    return () => {
      vivant = false;
    };
  }, []);

  if (!pret) return <View style={{ flex: 1, backgroundColor: PALETTE.fond }} />;
  return <ProfilPret langue={langue} jeton={jeton} />;
}

/** Monté seulement une fois le jeton lu : le premier `GET` part avec lui. */
function ProfilPret({
  langue,
  jeton,
}: {
  readonly langue: Language;
  readonly jeton: { readonly current: string | null };
}) {
  const token = useCallback(() => jeton.current, [jeton]);
  const profil = useProfil({ base: BASE, language: langue, token, magasin: ordinaire });
  return (
    <EcranProfil profil={profil} langue={screenLanguage(langue)} surRetour={() => router.back()} />
  );
}
