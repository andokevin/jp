/**
 * La pile « Mon compte » — F0.11
 *
 * Elle monte **une fois** le fournisseur d'état du compte *(voir
 * `features/reglages/contexte.tsx`)* : A, B, C et D en sont quatre vues, et le
 * 202 de C doit être vu par D sans second `GET`.
 *
 * Même lecture du trousseau que `app/verification.tsx` : le jeton est lu une
 * fois puis rendu par une fonction, que le client rappelle à chaque requête.
 * Il vit dans la référence que le client F0.2 tient à jour : une rotation
 * faite pour la preuve d'identité profite aussi aux appels du compte.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, Stack } from 'expo-router';
import type { JetonEnCours } from '@jp/identite';

import { FournisseurCompte } from '../../src/features/reglages/index.js';
import { PALETTE } from '../../src/composants/theme.js';
import { baseApi } from '../../src/noyau/config.js';
import { creerClientApi } from '../../src/noyau/client-api.js';
import { useEconomie } from '../../src/noyau/EconomieContexte.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';
import { compteLocal, etatSession, type CompteLocal } from '../../src/noyau/session.js';
import { ordinaire, secret } from '../../src/noyau/stockage.js';

const BASE = baseApi(process.env);

export default function PileCompte() {
  const jeton = useRef<JetonEnCours | null>(null);
  const [compte, setCompte] = useState<CompteLocal | null>(null);
  const [pret, setPret] = useState(false);
  const { langue } = useLangue();
  // F0.9 — le client est reconstruit quand le mode change : l'en-tête suit.
  const { actif: economieDonnees } = useEconomie();
  const client = useMemo(
    () => creerClientApi({ base: BASE, langue, economieDonnees, jeton }),
    [langue, economieDonnees],
  );

  useEffect(() => {
    let vivant = true;
    void (async () => {
      const session = await etatSession(secret);
      if (!vivant) return;
      if (session.quoi !== 'ouverte') {
        router.replace('/');
        return;
      }
      jeton.current = { token: session.token, expiresAt: session.expiresAt };
      // Adresse et mot de passe, mémorisés par F0.2 à l'ouverture de session.
      const local = await compteLocal(ordinaire);
      if (!vivant) return;
      setCompte(local);
      setPret(true);
    })();
    return () => {
      vivant = false;
    };
  }, []);

  if (!pret) return <View style={{ flex: 1, backgroundColor: PALETTE.fond }} />;

  return (
    <FournisseurCompte
      base={BASE}
      language={langue}
      token={() => jeton.current?.token ?? null}
      client={client}
      email={compte?.email ?? null}
      aUnMotDePasse={compte?.aUnMotDePasse ?? false}
    >
      <Stack screenOptions={{ headerShown: false }} />
    </FournisseurCompte>
  );
}
