/**
 * F0.10 — la ligne sous « Je prends », pour l'invité seulement (design §3.2)
 *
 * Posée par la fiche article (F1.15). À une personne connectée elle serait
 * fausse : pas d'inscription à faire. D'où `invite` obligatoire, et `null`
 * sinon — l'appelant n'a pas à s'en souvenir.
 */
import { StyleSheet, Text } from 'react-native';
import { GUEST_LABELS, type ScreenLanguage } from '@jp/identite';

import { PALETTE } from '../../../composants/theme.js';

export function IndicationJePrends(props: {
  readonly invite: boolean;
  readonly langue: ScreenLanguage;
}) {
  if (!props.invite) return null;
  return <Text style={styles.ligne}>{GUEST_LABELS[props.langue].takeHint}</Text>;
}

const styles = StyleSheet.create({
  ligne: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    color: PALETTE.texteSecondaire,
  },
});
