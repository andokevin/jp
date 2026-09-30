/** F1.11 — la barre d'onglets (design §2) : quatre onglets, l'actif souligné. */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PALETTE } from '../../../composants/theme.js';
import type { LibellesVitrine } from '../libelles.js';
import { ONGLETS, type Onglet } from '../vue.js';

export function OngletsVitrine(props: {
  readonly l: LibellesVitrine;
  readonly actif: Onglet;
  readonly surChoisir: (o: Onglet) => void;
}) {
  return (
    <View style={styles.barre} accessibilityRole="tablist">
      {ONGLETS.map((o) => {
        const choisi = o === props.actif;
        return (
          <Pressable
            key={o}
            onPress={() => props.surChoisir(o)}
            accessibilityRole="tab"
            accessibilityState={{ selected: choisi }}
            style={[styles.onglet, choisi && styles.choisi]}
          >
            <Text style={[styles.texte, choisi && styles.texteChoisi]} numberOfLines={1}>
              {props.l.onglets[o]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  barre: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.bordure,
    marginTop: 8,
  },
  onglet: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  choisi: { borderBottomColor: PALETTE.texte },
  texte: { fontSize: 15, color: PALETTE.texteSecondaire },
  texteChoisi: { color: PALETTE.texte, fontWeight: '700' },
});
