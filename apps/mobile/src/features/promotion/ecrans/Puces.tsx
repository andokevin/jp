/** V2-10 — un choix parmi quelques-uns (type, début, durée) : des puces de 48 dp. */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MIN_TAP_TARGET } from '@jp/ui';

import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';

export function Puces<T extends string | number>(props: {
  readonly titre: string;
  readonly choix: readonly { readonly valeur: T; readonly libelle: string }[];
  readonly valeur: T;
  readonly surChoix: (v: T) => void;
}) {
  return (
    <View style={styles.bloc} accessibilityRole="radiogroup" accessibilityLabel={props.titre}>
      {props.titre ? <Text style={styles.titre}>{props.titre}</Text> : null}
      <View style={styles.rangee}>
        {props.choix.map((c) => {
          const actif = c.valeur === props.valeur;
          return (
            <Pressable
              key={String(c.valeur)}
              onPress={() => props.surChoix(c.valeur)}
              accessibilityRole="radio"
              accessibilityState={{ selected: actif }}
              style={[styles.puce, actif && styles.puceActive]}
            >
              <Text style={[styles.texte, actif && styles.texteActif]}>{c.libelle}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: ESPACE.s },
  titre: { fontSize: 15, fontWeight: '600', color: PALETTE.texte },
  rangee: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.s },
  puce: {
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: ESPACE.m,
    justifyContent: 'center',
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  puceActive: { borderColor: PALETTE.action, backgroundColor: PALETTE.fondBandeau },
  texte: { fontSize: 15, color: PALETTE.texte },
  texteActif: { fontWeight: '700', color: PALETTE.action },
});
