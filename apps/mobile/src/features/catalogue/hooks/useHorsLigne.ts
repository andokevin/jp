/** Le réseau de l'appareil, pour le bandeau des écrans du catalogue (design §5). */
import { useEffect, useState } from 'react';

import { ecouterReseau } from '../../../noyau/abonnements.js';

export function useHorsLigne(): boolean {
  const [horsLigne, setHorsLigne] = useState(false);
  useEffect(
    () =>
      ecouterReseau({
        onOffline: () => setHorsLigne(true),
        onOnline: () => setHorsLigne(false),
      }),
    [],
  );
  return horsLigne;
}
