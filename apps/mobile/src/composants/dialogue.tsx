/**
 * Le dialogue de confirmation et la feuille modale — F0.2
 *
 * Deux enveloppes, une seule règle : **on peut toujours sortir**. Le retour
 * matériel d'Android referme les deux (`onRequestClose`), et l'appui hors de
 * la carte aussi. Un dialogue destructif dont on ne sort que par le bouton
 * rouge finit par être validé par lassitude.
 *
 * `Modal` du système plutôt qu'une vue posée en absolu : lui seul intercepte
 * le bouton retour et pose correctement le focus du lecteur d'écran. Une
 * superposition maison laisse l'écran du dessous atteignable au clavier et à
 * TalkBack, alors qu'il ne devrait plus l'être.
 */
import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { ESPACE, PALETTE, RAYONS, SERIF } from './theme.js';

/** Le voile sombre derrière les deux. Assez dense pour dire « ceci d'abord ». */
const VOILE = 'rgba(0, 0, 0, 0.48)';

export function DialogueConfirmation({
  visible,
  titre,
  icone,
  surFermeture,
  children,
  actions,
}: {
  readonly visible: boolean;
  readonly titre: string;
  readonly icone: ReactNode;
  readonly surFermeture: () => void;
  readonly children: ReactNode;
  readonly actions: ReactNode;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={surFermeture}
      statusBarTranslucent
    >
      {/*
       * Le voile est touchable, la carte ne l'est pas : sans ce second
       * `Pressable` en barrage, un appui n'importe où DANS le dialogue
       * traverserait et le refermerait.
       */}
      <Pressable style={styles.voile} onPress={surFermeture} accessibilityRole="button">
        <Pressable style={styles.carte} onPress={() => {}} accessibilityViewIsModal>
          <View style={styles.pastille}>{icone}</View>
          <Text style={styles.titre} accessibilityRole="header">
            {titre}
          </Text>
          <View style={styles.corps}>{children}</View>
          <View style={styles.actions}>{actions}</View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/**
 * La feuille modale, montée par le bas — l'écran de preuve d'identité.
 *
 * Elle glisse du bas et non du centre : elle contient une saisie, donc le
 * clavier va s'ouvrir, et une carte centrée se retrouverait à moitié sous le
 * clavier sur un écran de cinq pouces.
 */
export function FeuilleModale({
  visible,
  surFermeture,
  children,
}: {
  readonly visible: boolean;
  readonly surFermeture: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={surFermeture}
      statusBarTranslucent
    >
      <Pressable style={styles.voileBas} onPress={surFermeture} accessibilityRole="button">
        <Pressable style={styles.feuille} onPress={() => {}} accessibilityViewIsModal>
          {/* La poignée : elle dit « ça se ferme » sans un mot. */}
          <View style={styles.poignee} />
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  voile: {
    flex: 1,
    backgroundColor: VOILE,
    alignItems: 'center',
    justifyContent: 'center',
    padding: ESPACE.l,
  },
  voileBas: { flex: 1, backgroundColor: VOILE, justifyContent: 'flex-end' },

  carte: {
    width: '100%',
    maxWidth: 420,
    padding: ESPACE.l,
    gap: ESPACE.s + 4,
    borderRadius: RAYONS.champ + 4,
    backgroundColor: PALETTE.fond,
  },
  feuille: {
    paddingHorizontal: ESPACE.l,
    paddingTop: ESPACE.s,
    paddingBottom: ESPACE.xl,
    gap: ESPACE.s,
    borderTopLeftRadius: RAYONS.champ + 8,
    borderTopRightRadius: RAYONS.champ + 8,
    backgroundColor: PALETTE.fond,
  },
  poignee: {
    alignSelf: 'center',
    width: 44,
    height: 4,
    borderRadius: RAYONS.pilule,
    backgroundColor: PALETTE.bordure,
    marginBottom: ESPACE.s,
  },

  pastille: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    backgroundColor: PALETTE.fondDanger,
  },
  titre: {
    fontFamily: SERIF,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '600',
    color: PALETTE.texte,
  },
  corps: { gap: ESPACE.xs },
  actions: {
    marginTop: ESPACE.s,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: ESPACE.s,
  },
});
