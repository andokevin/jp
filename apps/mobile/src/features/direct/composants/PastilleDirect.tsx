/** V2-4a — la pastille d'état d'un direct : rouge « EN DIRECT », neutre sinon. */
import { StyleSheet, Text, View } from 'react-native';
import type { live } from '@jp/contracts';

import { PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesDirect } from '../libelles.js';

export function PastilleDirect(props: {
  readonly l: LibellesDirect;
  readonly statut: live.LivePublic['status'];
}) {
  const vif = props.statut === 'ongoing';
  return (
    <View style={[styles.pastille, vif ? styles.vif : styles.neutre]}>
      <Text
        style={[styles.texte, vif && styles.texteVif]}
        accessibilityLabel={props.l.statuts[props.statut]}
      >
        {vif ? '● ' : ''}
        {props.l.statuts[props.statut]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pastille: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RAYONS.pilule,
  },
  vif: { backgroundColor: PALETTE.danger },
  neutre: { backgroundColor: PALETTE.fondBandeau },
  texte: { fontSize: 12, fontWeight: '700', color: PALETTE.texte },
  texteVif: { color: PALETTE.texteInverse },
});
