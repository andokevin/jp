/**
 * V2-3 (F7.1) — le bouton « Suivre » : deux états, **la même largeur** (le
 * libellé change, la mise en page ne saute pas). Plein pour suivre, cerclé
 * et coché une fois suivie.
 */
import { Pressable, StyleSheet, Text } from 'react-native';

import { PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesAbonnements } from '../libelles.js';

export function BoutonSuivre(props: {
  readonly l: LibellesAbonnements;
  readonly boutique: string;
  /** `null` : état encore inconnu — le bouton attend, sans mentir. */
  readonly suivie: boolean | null;
  readonly enCours: boolean;
  readonly surAppui: () => void;
}) {
  const { l, suivie } = props;
  return (
    <Pressable
      onPress={props.surAppui}
      disabled={suivie === null || props.enCours}
      accessibilityRole="button"
      accessibilityState={{ selected: suivie === true, disabled: suivie === null }}
      accessibilityLabel={(suivie ? l.nePlusSuivreA11y : l.suivreA11y).replace(
        '{boutique}',
        props.boutique,
      )}
      hitSlop={6}
      style={[
        styles.bouton,
        suivie ? styles.suivi : styles.suivre,
        suivie === null && styles.attente,
      ]}
    >
      <Text style={[styles.texte, suivie ? styles.texteSuivi : styles.texteSuivre]}>
        {suivie ? l.suivi : l.suivre}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bouton: {
    width: 112,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1.5,
  },
  suivre: { backgroundColor: PALETTE.action, borderColor: PALETTE.action },
  suivi: { backgroundColor: PALETTE.fond, borderColor: PALETTE.bordure },
  attente: { opacity: 0.5 },
  texte: { fontSize: 15, fontWeight: '700' },
  texteSuivre: { color: PALETTE.texteInverse },
  texteSuivi: { color: PALETTE.texte },
});
