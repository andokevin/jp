/** F3.3 — une adresse du carnet (design §1) : nom, quartier, repères, numéro. */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { address } from '@jp/contracts';
import { SPACING, TYPOGRAPHY } from '@jp/ui';

import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { nomAffiche } from '../adresses-vue.js';
import type { LibellesAdresses } from '../libelles.js';

export function CarteAdresse(props: {
  readonly adresse: address.Address;
  readonly l: LibellesAdresses;
  readonly surModifier: () => void;
}) {
  const a = props.adresse;
  const nom = nomAffiche(a.label, props.l);
  return (
    <View style={styles.carte}>
      <View style={styles.entete}>
        <Text style={styles.nom} accessibilityRole="header" numberOfLines={1}>
          {nom}
        </Text>
        <Pressable
          onPress={props.surModifier}
          accessibilityRole="button"
          accessibilityLabel={`${props.l.modifier} ${nom}`}
          hitSlop={8}
          style={styles.cible}
        >
          <Text style={styles.lien}>{props.l.modifier}</Text>
        </Pressable>
      </View>
      <Text style={styles.quartier}>{a.neighborhood}</Text>
      {a.landmarks ? (
        <Text style={styles.discret} numberOfLines={2}>
          {a.landmarks}
        </Text>
      ) : null}
      {a.recipientPhone ? (
        <Text style={styles.discret}>{address.grouperTelephone(a.recipientPhone)}</Text>
      ) : null}
    </View>
  );
}

/** L'attente : une carte grise de la même hauteur (design §1). */
export function CarteFantome() {
  return <View style={[styles.carte, styles.fantome]} importantForAccessibility="no" />;
}

const styles = StyleSheet.create({
  carte: {
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    borderRadius: RAYONS.carte,
    padding: SPACING.m,
    marginBottom: SPACING.s,
    gap: 2,
  },
  fantome: { height: 96, backgroundColor: PALETTE.fondBandeau, borderColor: PALETTE.fondBandeau },
  entete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nom: { flex: 1, fontSize: 16, fontWeight: '600', color: PALETTE.texte },
  quartier: { fontSize: TYPOGRAPHY.body.size, color: PALETTE.texte },
  discret: {
    fontSize: TYPOGRAPHY.small.size,
    lineHeight: TYPOGRAPHY.small.lineHeight,
    color: PALETTE.texteSecondaire,
  },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
  cible: { minHeight: 44, justifyContent: 'center', paddingLeft: SPACING.s },
});
