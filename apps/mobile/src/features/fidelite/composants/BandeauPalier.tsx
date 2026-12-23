/** V2-11 (F7.19) — sur la vitrine : « Vous êtes cliente Or chez Miora · Encore 2 commandes pour VIP ». */
import { StyleSheet, Text, View } from 'react-native';
import type { loyalty } from '@jp/contracts';

import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesFidelite } from '../libelles.js';
import { dateCourte, texteProgression } from '../vue.js';

export function BandeauPalier(props: {
  readonly l: LibellesFidelite;
  readonly palier: loyalty.MyTier;
  readonly boutique: string;
}) {
  const { l, palier: m } = props;
  const progression = texteProgression(l, m);
  if (!m.tier && !progression) return null;
  return (
    <View style={styles.bandeau} accessibilityRole="summary">
      {m.tier ? <Text style={styles.fort}>{l.vousEtes(m.tier.name, props.boutique)}</Text> : null}
      {progression ? <Text style={styles.texte}>{progression}</Text> : null}
      {m.tier && m.keptUntil ? (
        <Text style={styles.gris}>{l.garde(dateCourte(l, m.keptUntil))}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bandeau: {
    marginHorizontal: ESPACE.m,
    marginBottom: ESPACE.s,
    padding: ESPACE.s,
    gap: 2,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.action,
  },
  fort: { fontSize: 15, fontWeight: '700', color: PALETTE.action },
  texte: { fontSize: 14, color: PALETTE.texte },
  gris: { fontSize: 13, color: PALETTE.texteSecondaire },
});
