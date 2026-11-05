/**
 * V2-4a — sur l'accueil, les directs en cours : une rangée qu'on fait défiler,
 * absente quand personne n'est en direct (aucune place prise pour rien).
 */
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { live } from '@jp/contracts';

import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesDirect } from '../libelles.js';

export function BandeauDirects(props: {
  readonly l: LibellesDirect;
  readonly directs: readonly live.LiveNowList['elements'][number][];
  readonly surOuvrir: (id: string) => void;
}) {
  if (props.directs.length === 0) return null;
  return (
    <View style={styles.bloc}>
      <Text
        style={styles.titre}
        accessibilityRole="header"
        accessibilityLabel={props.l.enDirectMaintenant}
      >
        ● {props.l.enDirectMaintenant}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rangee}
      >
        {props.directs.map((d) => (
          <Pressable
            key={d.id}
            onPress={() => props.surOuvrir(d.id)}
            accessibilityRole="button"
            accessibilityLabel={`${props.l.enDirect}, ${d.boutique.nom}, ${d.title}`}
            style={styles.carte}
          >
            <Text style={styles.boutique} numberOfLines={1}>
              {d.boutique.nom}
            </Text>
            <Text style={styles.sujet} numberOfLines={2}>
              {d.title}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: ESPACE.s, paddingVertical: ESPACE.s },
  titre: { fontSize: 16, fontWeight: '700', color: PALETTE.danger },
  rangee: { gap: ESPACE.s },
  carte: {
    width: 180,
    minHeight: 72,
    padding: ESPACE.s,
    gap: 2,
    borderRadius: RAYONS.carte,
    borderWidth: 1.5,
    borderColor: PALETTE.danger,
  },
  boutique: { fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  sujet: { fontSize: 13, color: PALETTE.texteSecondaire },
});
