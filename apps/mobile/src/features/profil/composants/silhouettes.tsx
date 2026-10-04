/**
 * Les cinq silhouettes — F0.5, design §2.4
 *
 * Des formes géométriques simples, pas des corps réalistes : il s'agit de
 * reconnaître une proportion, pas de se comparer à un dessin. Un seul choix ;
 * toucher la carte choisie la retire. Choisie : bord violet ET coche — la
 * couleur n'est jamais le seul signe.
 */
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { profile } from '@jp/contracts';
import { PROFILE_LABELS, type ScreenLanguage } from '@jp/identite';

import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import { nomSilhouette, SILHOUETTES } from '../vue.js';
import { Coche } from './choix.js';

export function CartesSilhouettes({
  langue,
  choisie,
  surAppui,
}: {
  readonly langue: ScreenLanguage;
  readonly choisie: profile.Morphology | null;
  readonly surAppui: (m: profile.Morphology) => void;
}) {
  const t = PROFILE_LABELS[langue];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.rangee}
      accessibilityRole="radiogroup"
      accessibilityLabel={t.sectionMorphology}
    >
      {profile.MORPHOLOGIES.map((m) => {
        const coche = m === choisie;
        return (
          <Pressable
            key={m}
            onPress={() => surAppui(m)}
            accessibilityRole="radio"
            accessibilityState={{ checked: coche }}
            accessibilityLabel={nomSilhouette(langue, m)}
            style={[styles.carte, coche && styles.carteCochee]}
          >
            {coche ? (
              <View style={styles.coin}>
                <Coche couleur={PALETTE.texteInverse} taille={14} />
              </View>
            ) : null}
            <Svg width={42} height={70} viewBox="0 0 60 100" accessibilityElementsHidden>
              <Path
                d={SILHOUETTES[m].d}
                stroke={PALETTE.texte}
                strokeWidth={3}
                strokeLinejoin="round"
                fill="none"
              />
            </Svg>
            <Text style={styles.lettre}>{SILHOUETTES[m].lettre}</Text>
            <Text style={styles.nom}>{t.morphologies[m]}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  rangee: { gap: ESPACE.s, paddingVertical: 2 },
  carte: {
    width: 96,
    minHeight: 128,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    padding: ESPACE.s,
    borderRadius: RAYONS.case,
    borderWidth: 1,
    borderColor: PALETTE.texteSecondaire,
    backgroundColor: PALETTE.fond,
  },
  carteCochee: { borderWidth: 2, borderColor: PALETTE.identite },
  coin: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: PALETTE.identite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lettre: { fontSize: 18, fontWeight: '700', color: PALETTE.texte },
  nom: { fontSize: 13, lineHeight: 17, color: PALETTE.texte, textAlign: 'center' },
});
