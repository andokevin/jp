/**
 * La route « /langue » — F0.8
 *
 * Elle branche l'écran sur le fournisseur de langue, et sait deux choses que
 * l'écran ne sait pas : si une session est ouverte (la ligne muette change) et
 * si le réseau est là (le bandeau).
 */
import { useEffect, useState } from 'react';
import { router } from 'expo-router';

import { EcranLangue } from '../src/features/reglages/index.js';
import { ecouterReseau } from '../src/noyau/abonnements.js';
import { useLangue } from '../src/noyau/LangueContexte.js';
import { etatSession } from '../src/noyau/session.js';
import { secret } from '../src/noyau/stockage.js';

export default function Langue() {
  const { langue, sync, choisir, reessayer } = useLangue();
  const [connecte, setConnecte] = useState(false);
  const [horsLigne, setHorsLigne] = useState(false);

  useEffect(() => {
    let vivant = true;
    void etatSession(secret).then((s) => {
      if (vivant) setConnecte(s.quoi === 'ouverte');
    });
    const fin = ecouterReseau({
      onOffline: () => setHorsLigne(true),
      onOnline: () => setHorsLigne(false),
    });
    return () => {
      vivant = false;
      fin();
    };
  }, []);

  return (
    <EcranLangue
      langue={langue}
      sync={sync}
      connecte={connecte}
      horsLigne={horsLigne}
      surChoix={choisir}
      surReessayer={reessayer}
      surRetour={() => router.back()}
    />
  );
}
