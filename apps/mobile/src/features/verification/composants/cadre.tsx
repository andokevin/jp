/**
 * L'ossature des écrans de vérification — bandeau, retour, titre
 *
 * **Ce n'est pas `PageAuth` de l'identité, et la différence tient en une
 * ligne** : ici on est DANS l'application, donc il y a un retour et pas de
 * wordmark. Le wordmark sert à dire « vous êtes chez JP » à quelqu'un qui
 * arrive d'un lien ; quelqu'un qui vient du studio le sait déjà, et la place
 * vaut mieux pour le contenu.
 *
 * Le bandeau hors ligne, lui, est identique et au même endroit — au-dessus de
 * tout. Hors ligne prime sur erreur *(les quatre états de `@jp/ui`)*, et une
 * information qui prime se lit en premier.
 */
import type { ReactNode, RefObject } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GUEST_LABELS, screenLanguage } from '@jp/identite';

import { IconeSansReseau } from '../../../composants/icones.js';
import { useLangue } from '../../../noyau/LangueContexte.js';
import { ESPACE, PALETTE, SERIF } from '../../../composants/theme.js';
import { CIBLE } from '../theme.js';

export function PageVerification({
  titre,
  horsLigne,
  texteHorsLigne,
  surRetour,
  defilement,
  pied,
  children,
}: {
  readonly titre: string;
  readonly horsLigne: boolean;
  readonly texteHorsLigne: string;
  readonly surRetour?: () => void;
  /** Pour remonter en haut de l'écran depuis l'appelant *(F0.11 : un 409 reçu)*. */
  readonly defilement?: RefObject<ScrollView | null>;
  /**
   * Collé en bas, hors du défilement *(F0.5 : « Enregistrer »)* : le bouton
   * reste sous le pouce quelle que soit la section lue.
   */
  readonly pied?: ReactNode;
  readonly children: ReactNode;
}) {
  // Revue UX V2 — le « Retour » lu par TalkBack suit la langue de l'écran :
  // il était écrit en français pour tout le monde.
  const { langue } = useLangue();
  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      {horsLigne ? (
        <View style={styles.bandeau} accessibilityLiveRegion="polite" accessibilityRole="alert">
          <IconeSansReseau taille={16} couleur={PALETTE.texte} />
          <Text style={styles.bandeauTexte}>{texteHorsLigne}</Text>
        </View>
      ) : null}

      <View style={styles.contenu}>
        {surRetour ? (
          <Pressable
            onPress={surRetour}
            accessibilityRole="button"
            accessibilityLabel={GUEST_LABELS[screenLanguage(langue)].back}
            // La zone touchable fait une cible entière pour une flèche de
            // 10 dp : c'est elle qui compte, pas le dessin *(C1)*.
            style={styles.retour}
          >
            <Text style={styles.chevron}>‹</Text>
          </Pressable>
        ) : null}
        <ScrollView
          {...(defilement ? { ref: defilement } : {})}
          contentContainerStyle={styles.defilement}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.titre} accessibilityRole="header">
            {titre}
          </Text>
          {children}
        </ScrollView>
        {pied ? <View style={styles.pied}>{pied}</View> : null}
      </View>
    </SafeAreaView>
  );
}

/** Le ressort qui colle le bouton en bas, sous le pouce. */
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
    minHeight: 38,
    paddingVertical: 6,
    paddingHorizontal: ESPACE.m,
    backgroundColor: PALETTE.fondBandeau,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: PALETTE.bordure,
  },
  bandeauTexte: { flexShrink: 1, fontSize: 13.5, fontWeight: '500', color: PALETTE.texte },
  contenu: { flex: 1, paddingHorizontal: ESPACE.m },
  retour: { width: CIBLE, height: CIBLE, justifyContent: 'center' },
  chevron: { fontSize: 30, lineHeight: 34, color: PALETTE.texte },
  defilement: { flexGrow: 1, paddingBottom: ESPACE.m },
  titre: {
    fontFamily: SERIF,
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '500',
    color: PALETTE.texte,
  },
  ressort: { flex: 1, minHeight: ESPACE.m },
  pied: {
    paddingTop: ESPACE.s,
    paddingBottom: ESPACE.s,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: PALETTE.bordure,
    backgroundColor: PALETTE.fond,
  },
});
