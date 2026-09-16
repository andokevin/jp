/**
 * Le nom que ce téléphone se donne — F0.2, RG-6
 *
 * **Ce fichier importe React Native. Il n'est donc PAS réexporté par
 * `src/index.ts`**, pour la même raison que `stockage.ts` : les paquets Expo
 * ne se chargent pas dans un test Node. Le nettoyage, lui, est partagé et
 * testé dans `@jp/identite`.
 *
 * `Platform.OS` et `Platform.Version` donnent « Android 13 » **sans aucune
 * dépendance nouvelle**. `expo-device` rendrait « Tecno Spark 8 », plus joli
 * dans la liste — mais sur un réseau de développement à 18 s par requête au
 * registre npm, une dépendance évitée est une demi-journée gagnée, et le
 * serveur borne de toute façon ce libellé à 64 caractères sans jamais lui
 * faire confiance.
 */
import { Platform } from 'react-native';
import { libelleValide } from '@jp/identite';

const SYSTEMES: Readonly<Record<string, string>> = {
  android: 'Android',
  ios: 'iPhone',
  web: 'Navigateur',
};

/** « Android 13 », « iPhone 17 » — nettoyé et borné comme le serveur l'exige. */
export function libelleAppareil(): string {
  const systeme = SYSTEMES[Platform.OS] ?? Platform.OS;
  const version = Platform.Version === undefined ? '' : ` ${String(Platform.Version)}`;
  return libelleValide(`${systeme}${version}`);
}
