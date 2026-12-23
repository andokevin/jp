/** V2-11 (F7.19) — sur la vitrine : « Vous êtes cliente Or chez Miora · Encore 2 commandes pour VIP ». */
import { StyleSheet, Text, View } from 'react-native';
import type { loyalty } from '@jp/contracts';

import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesFidelite } from '../libelles.js';
import { dateCourte, montantAr, texteOffre, texteProgression } from '../vue.js';

export function BandeauPalier(props: {
  readonly l: LibellesFidelite;
  readonly palier: loyalty.MyTier;
  readonly boutique: string;
}) {
  const { l, palier: m } = props;
  const progression = m.visible ? texteProgression(l, m) : null;
  if (!m.tier && !progression && m.offers.length === 0 && m.codes.length === 0) return null;
  return (
    <View style={styles.bandeau} accessibilityRole="summary">
      {m.tier ? <Text style={styles.fort}>{l.vousEtes(m.tier.name, props.boutique)}</Text> : null}
      {progression ? <Text style={styles.texte}>{progression}</Text> : null}
      {m.tier && m.keptUntil ? (
        <Text style={styles.gris}>{l.garde(dateCourte(l, m.keptUntil))}</Text>
      ) : null}
      {/* V2-12 (F7.24) — mes offres en clair ; celles des paliers suivants grisées. */}
      {m.offers.map((o, i) => (
        <Text key={i} style={o.eligible ? styles.fort : styles.gris}>
          {texteOffre(l, o)} · {l.jusquau(dateCourte(l, o.endsAt))}
        </Text>
      ))}
      {/* V2-12 (F7.9) — mes codes, posés tout seuls sur la prochaine commande. */}
      {m.codes.map((c) => (
        <Text key={c.code} style={styles.texte}>
          {l.monCode(c.code, montantAr(c.amountAriary), dateCourte(l, c.expiresAt))}
        </Text>
      ))}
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
