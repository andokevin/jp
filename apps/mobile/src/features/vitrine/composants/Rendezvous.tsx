/**
 * F1.19 — le bandeau du direct en cours (RC-1 : entre l'en-tête et les
 * onglets, la grille jamais masquée) et la carte du prochain direct (RC-2).
 */
import { StyleSheet, Text, View } from 'react-native';
import type { storefront } from '@jp/contracts';

import { PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesVitrine } from '../libelles.js';
import { quandDirect } from '../vue.js';

const ROUGE = '#C62828';

export function Rendezvous(props: {
  readonly l: LibellesVitrine;
  readonly live: storefront.StorefrontHeader['live'];
}) {
  const { l, live } = props;
  if (live.now) {
    return (
      <View
        style={styles.bandeau}
        accessible
        accessibilityRole="text"
        accessibilityLabel={`${l.enDirectMaintenant} : ${live.now.title}`}
      >
        <Text style={styles.bandeauTexte}>
          ● {l.enDirectMaintenant.toUpperCase()}
          <Text style={styles.bandeauTitre}> {live.now.title}</Text>
        </Text>
      </View>
    );
  }
  if (live.next) return <ProchainDirect l={l} next={live.next} />;
  return null;
}

export function ProchainDirect(props: {
  readonly l: LibellesVitrine;
  readonly next: NonNullable<storefront.StorefrontHeader['live']['next']>;
}) {
  const { l, next } = props;
  const texte = l.prochainDirect.replace('{quand}', quandDirect(l, next.scheduledStartAt));
  return (
    // Revue — l'étiquette entière : sur iOS, VoiceOver lirait l'émoji.
    <View style={styles.carte} accessible accessibilityLabel={`${texte} : ${next.title}`}>
      <Text style={styles.carteTitre}>
        <Text importantForAccessibility="no">📅 </Text>
        {texte}
      </Text>
      <Text style={styles.texte}>{next.title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bandeau: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: RAYONS.carte,
    backgroundColor: ROUGE,
  },
  bandeauTexte: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  bandeauTitre: { fontWeight: '400' },
  carte: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    gap: 2,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  carteTitre: { fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  texte: { fontSize: 15, color: PALETTE.texte },
});
