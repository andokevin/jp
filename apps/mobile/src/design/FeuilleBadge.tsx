/**
 * La feuille ouverte par un appui sur le badge — F0.7, fonctionnel §3.1
 *
 * Elle dit **exactement** ce qui a été vérifié, et rien sur le compte Mobile
 * Money : son titulaire est déclaré, pas vérifié *(`DP-17`)*. Le texte vient
 * des libellés partagés ; il n'est pas écrit ici.
 *
 * **Un `Modal` de React Native, pas une bibliothèque de feuille glissante** :
 * celle-ci ne glisse pas, ne se redimensionne pas, ne défile pas. Une
 * dépendance native de plus pour trois lignes de texte se paierait à chaque
 * montée de version d'Expo.
 *
 * Trois façons de la fermer, et toutes rendent l'écran tel qu'il était
 * *(RG-6)* : « J'ai compris », un appui sur le voile, le bouton retour
 * d'Android (`onRequestClose`).
 */
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { COLORS, MIN_TAP_TARGET, RADIUS, SHIELD_CHECK_ICON, SPACING, TYPOGRAPHY } from '@jp/ui';
import { VERIFICATION_LABELS, type ScreenLanguage } from '@jp/identite';

/** Le voile : noir à 50 %. `80` d'opacité en hexadécimal. */
const VOILE = '#00000080';

export function FeuilleBadge({
  ouverte,
  langue,
  fermer,
}: {
  readonly ouverte: boolean;
  readonly langue: ScreenLanguage;
  readonly fermer: () => void;
}) {
  const t = VERIFICATION_LABELS[langue];
  return (
    <Modal visible={ouverte} transparent animationType="slide" onRequestClose={fermer}>
      <Pressable
        style={styles.voile}
        onPress={fermer}
        accessibilityRole="button"
        accessibilityLabel={t.badgeSheetButton}
      >
        {/* Un appui DANS la feuille ne doit pas la fermer : il s'arrête ici. */}
        <Pressable style={styles.feuille} onPress={() => undefined} accessible={false}>
          <View style={styles.poignee} />
          <View style={styles.pastilleIcone}>
            <Svg width={28} height={28} viewBox={SHIELD_CHECK_ICON.viewBox}>
              {SHIELD_CHECK_ICON.paths.map((d) => (
                <Path
                  key={d}
                  d={d}
                  stroke={COLORS.identity}
                  strokeWidth={SHIELD_CHECK_ICON.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ))}
            </Svg>
          </View>
          <Text style={styles.titre} accessibilityRole="header">
            {t.badgeSheetTitle}
          </Text>
          <Text style={styles.corps}>{t.badgeSheetBody}</Text>
          <Pressable
            style={({ pressed }) => [styles.bouton, pressed && styles.boutonPresse]}
            onPress={fermer}
            accessibilityRole="button"
          >
            <Text style={styles.boutonTexte}>{t.badgeSheetButton}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  voile: { flex: 1, justifyContent: 'flex-end', backgroundColor: VOILE },
  feuille: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: RADIUS.large,
    borderTopRightRadius: RADIUS.large,
    paddingHorizontal: SPACING.l,
    paddingTop: SPACING.s,
    paddingBottom: SPACING.l,
    alignItems: 'center',
    gap: SPACING.m,
  },
  poignee: {
    width: 40,
    height: 4,
    borderRadius: RADIUS.round,
    backgroundColor: COLORS.border,
    marginBottom: SPACING.s,
  },
  pastilleIcone: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.round,
    alignItems: 'center',
    justifyContent: 'center',
    // Le violet très pâle : `1A` d'opacité, comme les pastilles de F0.6.
    backgroundColor: `${COLORS.identity}1A`,
  },
  titre: {
    fontSize: TYPOGRAPHY.heading.size,
    lineHeight: TYPOGRAPHY.heading.lineHeight,
    fontWeight: TYPOGRAPHY.heading.weight,
    color: COLORS.text,
    textAlign: 'center',
  },
  corps: {
    fontSize: TYPOGRAPHY.body.size,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  // Le bouton principal standard : framboise, pleine largeur, 48 dp au moins.
  // Il AGIT (il ferme) — il n'est donc pas violet (`R-Z2`).
  bouton: {
    alignSelf: 'stretch',
    minHeight: MIN_TAP_TARGET,
    borderRadius: RADIUS.medium,
    backgroundColor: COLORS.action,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.s,
  },
  boutonPresse: { backgroundColor: COLORS.actionPressed },
  boutonTexte: {
    fontSize: TYPOGRAPHY.body.size,
    fontWeight: '600',
    color: COLORS.textInverse,
  },
});
