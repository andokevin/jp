/**
 * F13.3 (lot MVP 3) — brancher la poussée sur ce téléphone.
 *
 * Ordre d'exécution de `activerPush`, appelée dès qu'une session est ouverte :
 *   1. un vrai téléphone (pas un simulateur), une plateforme Android ou iOS,
 *      un projet Expo configuré, et pas dans Expo Go — sinon rien, sans erreur ;
 *   2. le canal Android « default » (sans lui, Android 8+ n'affiche rien) ;
 *   3. la permission, demandée une fois ; refusée : rien ;
 *   4. le jeton Expo, envoyé à l'API pour cette session.
 * Chaque échec est avalé : la poussée est un plus, la boîte reste la source.
 *
 * **`expo-notifications` est chargé à la demande, jamais au démarrage.**
 * Depuis le SDK 53, Expo Go sur Android n'embarque plus son module natif
 * des notifications distantes : un `import` en tête de fichier y lève
 * « Cannot find native module 'ExpoTopicSubscriptionModule' » au chargement
 * de `app/_layout.tsx`, et toute l'application tombe avec lui. Chargé par
 * `charger()`, il n'est évalué que dans un vrai APK.
 */
import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import type * as ModuleNotifications from 'expo-notifications';

import type { ClientNotifications } from './api.js';
import { estJetonExpo, plateformePush, projetExpo } from './push-vue.js';

/** Expo Go (« store client ») : pas de notifications distantes, on n'y touche pas. */
export const DANS_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/** Le module des notifications, ou `null` là où il n'existe pas (Expo Go, échec de chargement). */
async function charger(): Promise<typeof ModuleNotifications | null> {
  if (DANS_EXPO_GO) return null;
  try {
    return await import('expo-notifications');
  } catch {
    return null;
  }
}

/** Au premier plan aussi, la notification s'affiche (en bannière et dans la liste). */
export function afficherAuPremierPlan(): void {
  void charger().then((N) =>
    N?.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    }),
  );
}

export async function activerPush(client: ClientNotifications): Promise<void> {
  try {
    const plateforme = plateformePush(Platform.OS);
    const projectId = projetExpo(Constants.expoConfig);
    if (!Device.isDevice || !plateforme || !projectId) return;
    const N = await charger();
    if (!N) return;
    if (plateforme === 'android') {
      await N.setNotificationChannelAsync('default', {
        name: 'JP',
        importance: N.AndroidImportance.DEFAULT,
      });
    }
    let { status } = await N.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await N.requestPermissionsAsync());
    if (status !== 'granted') return;
    const { data: token } = await N.getExpoPushTokenAsync({ projectId });
    if (!estJetonExpo(token)) return;
    await client.enregistrerAppareil({ token, platform: plateforme });
  } catch {
    // La poussée est un plus : la boîte de notifications reste la source.
  }
}

/**
 * Un appui sur une notification ouvre la boîte. Rend de quoi se désabonner,
 * tout de suite — l'abonnement, lui, arrive quand le module est chargé.
 */
export function ouvrirSurAppui(ouvrir: () => void): () => void {
  let abonnement: { remove(): void } | null = null;
  let fini = false;
  void charger().then((N) => {
    if (!N || fini) return;
    abonnement = N.addNotificationResponseReceivedListener(() => ouvrir());
  });
  return () => {
    fini = true;
    abonnement?.remove();
  };
}
