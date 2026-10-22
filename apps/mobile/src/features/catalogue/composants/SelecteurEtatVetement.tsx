/**
 * F1.18 (RF-1) — quatre cartes 2 × 2 (design §1). Un second appui sur la
 * carte choisie la désélectionne : l'état reste facultatif.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { article } from '@jp/contracts';

import { PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesArticle } from '../libelles.js';

const ICONES: Record<article.ClothingCondition, string> = {
  new_with_tags: '🏷',
  excellent: '✦',
  good: '◐',
  fair: '◔',
};

export function SelecteurEtatVetement(props: {
  readonly l: LibellesArticle;
  readonly valeur: article.ClothingCondition | null;
  readonly surChoix: (v: article.ClothingCondition | null) => void;
}) {
  return (
    <View style={styles.bloc}>
      <View style={styles.grille} accessibilityRole="radiogroup">
        {article.CLOTHING_CONDITIONS.map((c) => {
          const choisie = props.valeur === c;
          return (
            <Pressable
              key={c}
              onPress={() => props.surChoix(choisie ? null : c)}
              accessibilityRole="radio"
              accessibilityState={{ checked: choisie }}
              accessibilityLabel={props.l.conditions[c]}
              {...(choisie ? { accessibilityHint: props.l.etatRetirer } : {})}
              style={[styles.carte, choisie && styles.choisie]}
            >
              <Text style={styles.icone} importantForAccessibility="no">
                {ICONES[c]}
              </Text>
              <Text style={styles.texte} numberOfLines={2}>
                {props.l.conditions[c]}
                {choisie ? ' ✓' : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.aide}>{props.l.etatAide}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: 8 },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  carte: {
    width: '48%',
    minHeight: 64,
    padding: 12,
    gap: 4,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  choisie: { borderWidth: 2, borderColor: PALETTE.texte },
  icone: { fontSize: 18 },
  texte: { fontSize: 15, color: PALETTE.texte, fontWeight: '600' },
  aide: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
});
