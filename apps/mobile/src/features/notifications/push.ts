/**
 * F13.3 (lot MVP 3) — brancher la poussée sur ce téléphone.
 *
 * Ordre d'exécution de `activerPush`, appelée dès qu'une session est ouverte :
 *   1. un vrai téléphone (pas un simulateur), une plateforme Android ou iOS,
 *      un projet Expo configuré — sinon rien, sans erreur ;
 *   2. le canal Android « default » (sans lui, Android 8+ n'affiche rien) ;
 *   3. la permission, demandée une fois ; refusée : rien ;
 *   4. le jeton Expo, envoyé à l'API pour cette session.
 * Chaque échec est avalé : la poussée est un plus, la boîte reste la source.
 */
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

import type { ClientNotifications } from './api.js';
import { estJetonExpo, plateformePush, projetExpo } from './push-vue.js';

/** Au premier plan aussi, la notification s'affiche (en bannière et dans la liste). */
export function afficherAuPremierPlan(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function activerPush(client: ClientNotifications): Promise<void> {
  try {
    const plateforme = plateformePush(Platform.OS);
    const projectId = projetExpo(Constants.expoConfig);
    if (!Device.isDevice || !plateforme || !projectId) return;
    if (plateforme === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'JP',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    if (!estJetonExpo(token)) return;
    await client.enregistrerAppareil({ token, platform: plateforme });
  } catch {
    // La poussée est un plus : la boîte de notifications reste la source.
  }
}

/** Un appui sur une notification ouvre la boîte. Rend de quoi se désabonner. */
export function ouvrirSurAppui(ouvrir: () => void): () => void {
  const abonnement = Notifications.addNotificationResponseReceivedListener(() => ouvrir());
  return () => abonnement.remove();
}
