/**
 * L'ossature d'un écran de réglages — F0.2
 *
 * Elle diffère de `PageAuth` sur un point qui n'est pas cosmétique : ici, on
 * vient de quelque part et on y retourne. D'où la flèche de retour, absente de
 * l'écran de connexion — qui, lui, est un point d'entrée et n'a pas d'arrière.
 *
 * Le wordmark reste, à droite : c'est la seule chose qui dit à qui l'on confie
 * son compte, sur un écran dont tout le sujet est la sécurité.
 */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MIN_TAP_TARGET } from '@jp/ui';

import { IconeRetour } from '../../../composants/icones.js';
import { ESPACE, PALETTE, SERIF } from '../../../composants/theme.js';

export function PageReglages({
  retour,
  surRetour,
  bandeau,
  children,
}: {
  readonly retour: string;
  readonly surRetour: () => void;
  /** Hors ligne ou succès — au-dessus de tout, parce qu'ils priment sur le reste. */
  readonly bandeau?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      <View style={styles.entete}>
        <Pressable
          onPress={surRetour}
          accessibilityRole="button"
          accessibilityLabel={retour}
          style={styles.retour}
          hitSlop={ESPACE.s}
        >
          <IconeRetour taille={18} couleur={PALETTE.texte} />
          <Text style={styles.retourTexte}>{retour}</Text>
        </Pressable>
        <Text style={styles.marque}>
          JP<Text style={styles.marqueSuite}> — Je prends</Text>
        </Text>
      </View>

      {bandeau}

      <View style={styles.contenu}>{children}</View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PALETTE.fond },
  entete: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: ESPACE.m,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: PALETTE.bordure,
  },
  retour: {
    minHeight: MIN_TAP_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  retourTexte: { fontSize: 15, fontWeight: '500', color: PALETTE.texte },
  marque: { fontFamily: SERIF, fontSize: 15, fontWeight: '600', color: PALETTE.identite },
  marqueSuite: { fontWeight: '400' },
  contenu: { flex: 1, paddingHorizontal: ESPACE.m },
});
