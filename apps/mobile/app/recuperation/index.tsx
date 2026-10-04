/**
 * La route « /recuperation » — F0.3. Le numéro reçu est rangé sur
 * l'appareil, puis « Suivre ma demande » ouvre le dossier.
 */
import { router } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { EcranRecuperation } from '../../src/features/recuperation/index.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';
import { baseApi } from '../../src/noyau/config.js';
import { rangerDossier } from '../../src/noyau/dossier.js';
import { ordinaire } from '../../src/noyau/stockage.js';

const BASE = baseApi(process.env);

export default function Recuperation() {
  const { langue } = useLangue();
  return (
    <EcranRecuperation
      base={BASE}
      langue={screenLanguage(langue)}
      surRecue={(r, nouvelleAdresse) =>
        void rangerDossier(ordinaire, { numero: r.numero, nouvelleAdresse })
      }
      surSuivre={(numero) => router.replace(`/recuperation/${numero}`)}
    />
  );
}
