/**
 * L'onglet « Accueil » — ce qui attend la personne, puis la découverte.
 *
 * De haut en bas, par ordre d'urgence : les bandeaux de compte (désactivation,
 * économie de données), le panier s'il garde des réservations — elles
 * expirent —, puis la découverte. La cloche, en haut à droite, porte le nombre
 * de notifications non lues (heuristique 1 : l'état est visible sans chercher).
 *
 * L'écran défile : sur un téléphone de cinq pouces, rien ne doit sortir de
 * l'écran sans pouvoir y revenir.
 */
import type { ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ESPACE, HAUTEUR_CONTROLE, PALETTE, RAYONS, SERIF } from '../../../composants/theme.js';
import { IconeCloche, IconeChevron } from '../composants/icones.js';
import type { LibellesCoquille } from '../libelles.js';
import { pastille, textePanier } from '../vue.js';

export function EcranAccueil(props: {
  readonly l: LibellesCoquille;
  readonly nbPanier: number;
  readonly nbNotifications: number;
  /** Les bandeaux de compte, posés par la route (ils viennent de `reglages`). */
  readonly bandeaux?: ReactNode;
  /** La découverte (lot B) ; absente : l'état vide qui dit ce qui viendra ici. */
  readonly decouverte?: ReactNode;
  /** Tirer pour actualiser : la découverte et les pastilles relues. */
  readonly actualisation?: { readonly enCours: boolean; readonly surActualiser: () => void };
  readonly surPanier: () => void;
  readonly surNotifications: () => void;
}) {
  const { l } = props;
  const panier = textePanier(l, props.nbPanier);
  const nonLues = pastille(props.nbNotifications);
  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <View style={styles.entete}>
        <Text style={styles.marque} accessibilityRole="header">
          JP<Text style={styles.marqueSuite}> — Je prends</Text>
        </Text>
        <Pressable
          onPress={props.surNotifications}
          accessibilityRole="button"
          accessibilityLabel={l.notificationsA11y.replace('{n}', String(props.nbNotifications))}
          style={styles.cloche}
          hitSlop={4}
        >
          <IconeCloche taille={24} couleur={PALETTE.texte} />
          {nonLues ? (
            <View style={styles.pastille}>
              <Text style={styles.pastilleTexte}>{nonLues}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.defilement}
        {...(props.actualisation
          ? {
              refreshControl: (
                <RefreshControl
                  refreshing={props.actualisation.enCours}
                  onRefresh={props.actualisation.surActualiser}
                  colors={[PALETTE.action]}
                  tintColor={PALETTE.action}
                />
              ),
            }
          : {})}
      >
        {props.bandeaux}
        <View style={styles.accroche}>
          <Text style={styles.bonjour}>{l.bonjour}</Text>
          <Text style={styles.sousTitre}>{l.sousTitre}</Text>
        </View>

        {panier ? (
          <Pressable
            onPress={props.surPanier}
            accessibilityRole="button"
            accessibilityHint={l.voirPanier}
            style={styles.carte}
          >
            <View style={styles.carteTexte}>
              <Text style={styles.carteTitre}>{panier}</Text>
              <Text style={styles.carteAide}>{l.panierEnCoursAide}</Text>
              <Text style={styles.carteLien}>{l.voirPanier}</Text>
            </View>
            <IconeChevron taille={20} couleur={PALETTE.action} />
          </Pressable>
        ) : null}

        <Text style={styles.section} accessibilityRole="header">
          {l.decouvrirTitre}
        </Text>
        {props.decouverte ?? (
          <View style={styles.vide}>
            <Text style={styles.videTexte}>{l.decouvrirVide}</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PALETTE.fond },
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: ESPACE.m,
    minHeight: HAUTEUR_CONTROLE,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.bordure,
  },
  marque: { fontFamily: SERIF, fontSize: 22, fontWeight: '600', color: PALETTE.identite },
  marqueSuite: { fontSize: 16, fontWeight: '400' },
  cloche: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  pastille: {
    position: 'absolute',
    top: 6,
    right: 4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: PALETTE.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastilleTexte: { color: PALETTE.texteInverse, fontSize: 11, fontWeight: '700' },
  defilement: { padding: ESPACE.m, gap: ESPACE.m, paddingBottom: ESPACE.l },
  accroche: { gap: ESPACE.xs },
  bonjour: { fontSize: 24, fontWeight: '700', color: PALETTE.texte },
  sousTitre: { fontSize: 16, lineHeight: 22, color: PALETTE.texteSecondaire },
  carte: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.m,
    padding: ESPACE.m,
    borderRadius: RAYONS.carte,
    borderWidth: 1.5,
    borderColor: PALETTE.action,
    backgroundColor: PALETTE.fond,
  },
  carteTexte: { flex: 1, gap: ESPACE.xs },
  carteTitre: { fontSize: 17, fontWeight: '700', color: PALETTE.texte },
  carteAide: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  carteLien: { fontSize: 15, fontWeight: '600', color: PALETTE.action, marginTop: ESPACE.xs },
  section: { fontSize: 18, fontWeight: '700', color: PALETTE.texte, marginTop: ESPACE.s },
  vide: {
    padding: ESPACE.m,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  videTexte: { fontSize: 15, lineHeight: 22, color: PALETTE.texteSecondaire },
});
