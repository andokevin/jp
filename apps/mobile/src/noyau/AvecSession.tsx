/**
 * Une route à compte : la session est relue au trousseau ; sans session,
 * retour à « / ». Les enfants reçoivent le lecteur du jeton (F3.7 — le
 * câblage des routes `/commande/:id` et `/commandes`, jusque-là recopié).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';

import { PALETTE } from '../composants/theme.js';
import { etatSession } from './session.js';
import { secret } from './stockage.js';

export function AvecSession(props: {
  readonly children: (lireJeton: () => string | null) => ReactNode;
}) {
  const jeton = useRef<string | null>(null);
  const [pret, setPret] = useState(false);
  useEffect(() => {
    let vivant = true;
    void etatSession(secret).then((session) => {
      if (!vivant) return;
      if (session.quoi !== 'ouverte') {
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
  return <>{props.children(() => jeton.current)}</>;
}
