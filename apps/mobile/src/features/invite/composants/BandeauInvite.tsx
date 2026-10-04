/**
 * F0.10 (RI-8) — « Vos achats sont protégés par JP · Créer mon compte »
 *
 * Design §3.1 : en BAS, permanent, jamais refermable. Le haut est aux alertes
 * (compte désactivé, connexion lente) ; celui-ci explique, il ne prévient
 * pas. Et c'est la seule porte vers le compte sur l'accueil invité.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GUEST_LABELS, type ScreenLanguage } from '@jp/identite';

import { PALETTE } from '../../../composants/theme.js';

export function BandeauInvite(props: {
  readonly langue: ScreenLanguage;
  readonly surCreerCompte: () => void;
}) {
  const t = GUEST_LABELS[props.langue];
  return (
    // `edges={['bottom']}` : le bandeau descend jusqu'au bord, son texte reste
    // au-dessus de la barre de geste.
    <SafeAreaView edges={['bottom']} style={styles.fond}>
      <View style={styles.ligne}>
        <Text style={styles.phrase}>{t.guestBanner}</Text>
        <Pressable
          onPress={props.surCreerCompte}
          accessibilityRole="link"
          hitSlop={8}
          style={styles.lien}
        >
          <Text style={styles.lienTexte}>{t.createAccount}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fond: {
    backgroundColor: PALETTE.fondBandeau,
    borderTopWidth: 1,
    borderTopColor: PALETTE.bordure,
  },
  ligne: {
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // `flexShrink` : en malagasy la phrase passe sur deux lignes, le lien garde
  // sa place au lieu d'être poussé hors de l'écran.
  phrase: { flex: 1, flexShrink: 1, fontSize: 14, lineHeight: 20, color: PALETTE.texte },
  lien: { minHeight: 48, minWidth: 48, justifyContent: 'center' },
  lienTexte: {
    fontSize: 14,
    fontWeight: '700',
    color: PALETTE.action,
    textDecorationLine: 'underline',
  },
});
