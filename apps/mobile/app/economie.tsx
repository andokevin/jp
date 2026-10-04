/**
 * La route « /economie » — F0.9
 *
 * Elle branche l'écran sur les deux fournisseurs (langue, économie) et sait si
 * une session est ouverte — la ligne muette en dépend.
 */
import { useEffect, useState } from 'react';
import { router } from 'expo-router';

import { EcranEconomie } from '../src/features/reglages/index.js';
import { useEconomie } from '../src/noyau/EconomieContexte.js';
import { useLangue } from '../src/noyau/LangueContexte.js';
import { etatSession } from '../src/noyau/session.js';
import { secret } from '../src/noyau/stockage.js';

export default function Economie() {
  const { langue } = useLangue();
  const e = useEconomie();
  const [connecte, setConnecte] = useState(false);

  useEffect(() => {
    let vivant = true;
    void etatSession(secret).then((s) => {
      if (vivant) setConnecte(s.quoi === 'ouverte');
    });
    return () => {
      vivant = false;
    };
  }, []);

  return (
    <EcranEconomie
      langue={langue}
      actif={e.actif}
      sync={e.sync}
      connecte={connecte}
      horsLigne={e.horsLigne}
      surBascule={e.basculer}
      surReessayer={e.reessayer}
      surRetour={() => router.back()}
    />
  );
}
