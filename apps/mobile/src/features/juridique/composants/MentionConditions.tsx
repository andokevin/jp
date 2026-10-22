/**
 * F13.7 (RC-1) — sous « Recevoir le code » : la personne voit, avant de se
 * connecter, ce qu'elle accepte, et peut le lire. Deux liens dans la phrase.
 */
import { StyleSheet, Text } from 'react-native';

import { PALETTE } from '../../../composants/theme.js';
import type { LibellesJuridique } from '../libelles.js';

export function MentionConditions(props: {
  readonly l: LibellesJuridique;
  readonly surCgu: () => void;
  readonly surConfidentialite: () => void;
}) {
  const { l } = props;
  return (
    <Text style={styles.mention}>
      {l.mentionAvant}
      <Text style={styles.lien} accessibilityRole="link" onPress={props.surCgu}>
        {l.mentionCgu}
      </Text>
      {l.mentionEt}
      <Text style={styles.lien} accessibilityRole="link" onPress={props.surConfidentialite}>
        {l.mentionConfidentialite}
      </Text>
      {l.mentionApres}
    </Text>
  );
}

const styles = StyleSheet.create({
  mention: {
    fontSize: 13,
    lineHeight: 19,
    color: PALETTE.texteSecondaire,
    textAlign: 'center',
    marginTop: 12,
  },
  lien: { color: PALETTE.action, fontWeight: '600', textDecorationLine: 'underline' },
});
