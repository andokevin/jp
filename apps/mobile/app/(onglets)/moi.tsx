/** L'onglet « Moi » (`/moi`) — le compte, les préférences, la vente, la sortie. */
import { useCallback } from 'react';
import { router, useFocusEffect, type Href } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { EcranMoi, LIBELLES_COQUILLE, useConnecte } from '../../src/features/coquille/index.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

export default function Moi() {
  const { langue } = useLangue();
  const ecran = screenLanguage(langue);
  const { compte, pastilles, recharger, seDeconnecter } = useConnecte();
  useFocusEffect(useCallback(() => recharger(), [recharger]));
  return (
    <EcranMoi
      l={LIBELLES_COQUILLE[ecran]}
      langue={ecran}
      email={compte?.email ?? null}
      nbNotifications={pastilles.notifications}
      // Les routes de `SECTIONS_MOI` sont toutes des routes de l'appli ; les
      // routes typées (générées par `expo start`) ne connaissent pas `string`.
      surAller={(route) => router.push(route as Href)}
      surDeconnexion={seDeconnecter}
    />
  );
}
