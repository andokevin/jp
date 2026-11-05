/** V2-5 — sur l'accueil, l'entrée du fil des boutiques suivies. */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesFil } from '../libelles.js';

export function LienFil(props: { readonly l: LibellesFil; readonly surAppui: () => void }) {
  return (
    <Pressable
      onPress={props.surAppui}
      accessibilityRole="link"
      // Revue UX V2 — sans lui, TalkBack lisait aussi le chevron « › ».
      accessibilityLabel={`${props.l.entree}, ${props.l.entreeAide}`}
      style={styles.carte}
    >
      <View style={styles.textes}>
        <Text style={styles.titre}>{props.l.entree}</Text>
        <Text style={styles.aide}>{props.l.entreeAide}</Text>
      </View>
      <Text style={styles.chevron} importantForAccessibility="no">
        ›
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  carte: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    padding: ESPACE.m,
    marginVertical: ESPACE.s,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  textes: { flex: 1, gap: 2 },
  titre: { fontSize: 16, fontWeight: '700', color: PALETTE.texte },
  aide: { fontSize: 13, color: PALETTE.texteSecondaire },
  chevron: { fontSize: 24, color: PALETTE.texteSecondaire },
});
