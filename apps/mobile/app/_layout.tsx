/**
 * La racine de l'application — S8.1
 *
 * `expo-router` construit la navigation depuis l'arborescence de ce dossier :
 * `app/index.tsx` est la route « / ». Ce fichier est le cadre commun à toutes
 * les routes, et il ne porte que ce qui vaut pour toutes.
 *
 * **Aucun en-tête de navigation.** Les maquettes n'en dessinent pas : chaque
 * écran porte son propre chrome — le wordmark, le bandeau hors ligne. Une
 * barre de titre par-dessus mangerait 56 dp de hauteur utile pour répéter
 * ce que le titre de l'écran dit déjà.
 *
 * `SafeAreaProvider` est ici et pas dans les écrans : c'est un contexte, et
 * un contexte posé deux fois donne deux valeurs. Les écrans consomment
 * `SafeAreaView`, ils ne le fournissent pas.
 */
// En premier : `crypto.randomUUID` doit exister avant toute clé d'idempotence.
import '../src/noyau/crypto-appareil.js';
import { useEffect } from 'react';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { LogBox } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { baseApi } from '../src/noyau/config.js';
import { brancherDiagnosticReseau } from '../src/noyau/diagnostic-reseau.js';
import { FournisseurEconomie } from '../src/noyau/EconomieContexte.js';
import { FournisseurLangue } from '../src/noyau/LangueContexte.js';
import { afficherAuPremierPlan, ouvrirSurAppui } from '../src/features/notifications/index.js';

// Avant tout client : en développement, chaque requête s'écrit dans le
// terminal d'Expo (noyau/diagnostic-reseau). Les lignes « [dev] » restent dans
// le terminal : pas de bulle par requête par-dessus les boutons.
if (__DEV__) {
  LogBox.ignoreLogs(['[dev]']);
  brancherDiagnosticReseau();
}

const BASE = baseApi(process.env);

// F13.3 — une notification reçue l'application ouverte s'affiche aussi.
afficherAuPremierPlan();

export default function Racine() {
  // F13.3 — un appui sur une notification ouvre la boîte, d'où chaque ligne
  // mène à son écran (commande, fil de remise…).
  useEffect(() => ouvrirSurAppui(() => router.push('/notifications')), []);
  return (
    <SafeAreaProvider>
      {/* Fond clair partout : les icônes système doivent être sombres. */}
      <StatusBar style="dark" />
      {/*
       * F0.8 — la langue est un contexte de TOUTE l'application : posée ici,
       * une fois, pour que chaque route la lise et qu'un changement les
       * re-rende toutes au même instant (RL-5).
       */}
      <FournisseurLangue base={BASE}>
        {/* F0.9 — l'économie de données, même principe : une source, lue partout. */}
        <FournisseurEconomie base={BASE}>
          <Stack screenOptions={{ headerShown: false }} />
        </FournisseurEconomie>
      </FournisseurLangue>
    </SafeAreaProvider>
  );
}
