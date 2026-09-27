/**
 * L'ossature de l'écran — bandeau hors ligne, wordmark, zone de contenu
 *
 * **Le bandeau est au-dessus de tout, y compris du wordmark.** Ce n'est pas
 * une question de goût : hors ligne prime sur erreur *(les quatre états de
 * `@jp/ui`)*, et une information qui prime se lit en premier. Rangé plus bas,
 * il serait découvert après le message d'erreur qu'il est censé remplacer.
 *
 * Le contenu est un `flex: 1` avec un ressort avant le bouton : c'est ce qui
 * colle l'action en bas de l'écran, sous le pouce, quelle que soit la
 * longueur du texte au-dessus. Le malgache est ~30 % plus long que le
 * français — sans ce ressort, le bouton sauterait à chaque bascule de langue.
 */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MIN_TAP_TARGET, SPACING, TYPOGRAPHY } from '@jp/ui';
import { LABELS, LANGUAGE_LABELS, SCREEN_LANGUAGES, type ScreenLanguage } from '@jp/identite';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconeSansReseau } from '../../../composants/icones.js';
import { ESPACE, PALETTE, SERIF } from '../../../composants/theme.js';

export function PageAuth({
  horsLigne,
  texteHorsLigne,
  langue,
  surLangue,
  children,
}: {
  readonly horsLigne: boolean;
  readonly texteHorsLigne: string;
  /** F0.8 — avec `surLangue`, la bascule MG / FR au-dessus du wordmark. */
  readonly langue?: ScreenLanguage;
  readonly surLangue?: (l: ScreenLanguage) => void;
  readonly children: ReactNode;
}) {
  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      {horsLigne ? (
        /*
         * `accessibilityLiveRegion` : le lecteur d'écran annonce l'apparition
         * du bandeau sans qu'on lui vole le focus. Sans cet attribut, une
         * personne aveugle continuerait de remplir un formulaire dont le
         * bouton vient d'être désactivé sous ses doigts.
         */
        <View style={styles.bandeau} accessibilityLiveRegion="polite" accessibilityRole="alert">
          <IconeSansReseau taille={16} couleur={PALETTE.texte} />
          <Text style={styles.bandeauTexte}>{texteHorsLigne}</Text>
        </View>
      ) : null}

      <View style={styles.contenu}>
        {langue && surLangue ? <BasculeLangue langue={langue} surLangue={surLangue} /> : null}
        <View style={[styles.ligneMarque, langue && surLangue ? styles.ligneMarqueBasse : null]}>
          <Text style={styles.marque}>
            JP<Text style={styles.marqueSuite}> — Je prends</Text>
          </Text>
        </View>
        {children}
      </View>
    </SafeAreaView>
  );
}

/**
 * La bascule MG / FR — F0.8, design §3.
 *
 * **Une rangée à part, au-dessus du wordmark, alignée à droite** : dans la
 * rangée du wordmark, les deux se chevaucheraient sur 320 dp. L'actif se dit
 * par trois signes — graisse, soulignement, couleur — jamais la couleur seule
 * *(R-Z1)*, et ni framboise ni violet : c'est un réglage, pas l'action.
 * Chaque bouton est LU par le nom de sa langue (« Malagasy »), pas « M G ».
 */
function BasculeLangue({
  langue,
  surLangue,
}: {
  readonly langue: ScreenLanguage;
  readonly surLangue: (l: ScreenLanguage) => void;
}) {
  return (
    <View
      style={styles.bascule}
      accessibilityRole="radiogroup"
      accessibilityLabel={LANGUAGE_LABELS[langue].languageSwitchA11y}
    >
      {SCREEN_LANGUAGES.map((l) => {
        const actif = l === langue;
        return (
          <Pressable
            key={l}
            onPress={() => surLangue(l)}
            accessibilityRole="radio"
            accessibilityState={{ checked: actif }}
            accessibilityLabel={LANGUAGE_LABELS[langue].languageNameOf[l]}
            accessibilityLanguage={l}
            style={styles.basculeBouton}
          >
            <Text style={[styles.basculeTexte, actif && styles.basculeActif]}>
              {LABELS[langue].languageOf[l]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Le ressort qui pousse le bouton en bas. Nommé, pour qu'on sache pourquoi. */
export function Ressort() {
  return <View style={styles.ressort} />;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PALETTE.fond },
  bandeau: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: ESPACE.s,
    height: 38,
    backgroundColor: PALETTE.fondBandeau,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: PALETTE.bordure,
  },
  bandeauTexte: { fontSize: 13.5, fontWeight: '500', color: PALETTE.texte },
  contenu: { flex: 1, paddingHorizontal: ESPACE.m },
  ligneMarque: { height: 52, alignItems: 'center', justifyContent: 'center' },
  // Avec la bascule au-dessus : 52 → 40, pour un coût net de +36 dp que le
  // ressort absorbe (design §3).
  ligneMarqueBasse: { height: 40 },
  bascule: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.xs,
    minHeight: MIN_TAP_TARGET,
  },
  basculeBouton: {
    minWidth: MIN_TAP_TARGET,
    minHeight: MIN_TAP_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  basculeTexte: {
    fontSize: TYPOGRAPHY.body.size,
    color: PALETTE.texteSecondaire,
    paddingBottom: 2,
    borderBottomWidth: 2,
    borderColor: 'transparent',
  },
  basculeActif: { fontWeight: '700', color: PALETTE.texte, borderColor: PALETTE.texte },
  marque: { fontFamily: SERIF, fontSize: 17, fontWeight: '600', color: PALETTE.identite },
  marqueSuite: { fontWeight: '400' },
  ressort: { flex: 1, minHeight: ESPACE.m },
});
