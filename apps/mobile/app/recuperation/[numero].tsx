/**
 * La route « /recuperation/[numero] » — F0.3. Au code juste, la session est
 * rangée comme à la connexion ordinaire, le dossier oublié, et l'on revient à
 * « / », qui lit la session et ouvre l'accueil.
 */
import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { EcranDossier } from '../../src/features/recuperation/index.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';
import { baseApi } from '../../src/noyau/config.js';
import { lireDossier, oublierDossier } from '../../src/noyau/dossier.js';
import { memoriserCompte, ouvrirSession, secretsDepuisReponse } from '../../src/noyau/session.js';
import { ordinaire, secret } from '../../src/noyau/stockage.js';

const BASE = baseApi(process.env);

export default function Dossier() {
  const { langue } = useLangue();
  const { numero } = useLocalSearchParams<{ numero: string }>();
  const [adresse, setAdresse] = useState<string | null>(null);

  useEffect(() => {
    void lireDossier(ordinaire).then((d) => {
      if (d && d.numero === numero) setAdresse(d.nouvelleAdresse);
    });
  }, [numero]);

  return (
    <EcranDossier
      base={BASE}
      langue={screenLanguage(langue)}
      numero={String(numero)}
      nouvelleAdresse={adresse}
      surSession={(s) => {
        void (async () => {
          // F0.2 — les deux secrets au trousseau, l'adresse et le mot de passe
          // au magasin ordinaire : la route « / » relira la session ouverte.
          await ouvrirSession(secretsDepuisReponse(s), secret);
          await memoriserCompte(
            { email: s.user.email, aUnMotDePasse: s.user.hasPassword },
            ordinaire,
          );
          await oublierDossier(ordinaire);
          router.replace('/');
        })();
      }}
      surCreerCompte={() => router.replace('/')}
      surNouvelle={() => router.replace('/recuperation')}
      surFin={() => void oublierDossier(ordinaire)}
    />
  );
}
