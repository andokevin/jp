/**
 * Les boutons destructifs — F0.2
 *
 * **Le framboise ne devient jamais un bouton de destruction** *(D-22)*. Il est
 * la couleur de l'action d'achat ; couper un appareil emprunte le rouge
 * d'alerte, et la frontière est stricte des deux côtés — un bouton rouge ne
 * vend rien, un bouton framboise ne détruit rien.
 *
 * Deux formes pour deux poids :
 *
 *   · le **lien** de rangée, pour couper UN appareil — discret, il ne doit pas
 *     concurrencer la lecture de la liste ;
 *   · le **contour** pleine largeur, pour tout couper — visible, mais vide :
 *     un aplat rouge pleine largeur en bas d'un écran de réglages ressemble à
 *     un bouton de validation, et se touche par réflexe.
 *
 * Le bouton PLEIN, lui, n'apparaît que dans le dialogue de confirmation, au
 * moment où l'intention est déjà exprimée.
 */
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { MIN_TAP_TARGET } from '@jp/ui';

import { ESPACE, HAUTEUR_CONTROLE, PALETTE, RAYONS } from './theme.js';

/** Le « Déconnecter » d'une rangée. Sa zone tactile dépasse son texte. */
export function LienDestructif({
  texte,
  actif,
  surAppui,
  accessibilityLabel,
}: {
  readonly texte: string;
  readonly actif: boolean;
  readonly surAppui: () => void;
  /** Revue UX V2 — « Retirer {article} du panier » : le mot visible seul ne dit pas quoi. */
  readonly accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={surAppui}
      disabled={!actif}
      accessibilityRole="button"
      accessibilityState={{ disabled: !actif }}
      {...(accessibilityLabel ? { accessibilityLabel } : {})}
      // La cible fait 48 dp de haut alors que le texte en fait 17 : c'est
      // l'écart entre « ça marche sur mon écran » et « ça marche avec un
      // pouce, dans un taxi-be ».
      hitSlop={ESPACE.s}
      style={styles.lien}
    >
      <Text style={[styles.texteLien, !actif && styles.eteint]}>{texte}</Text>
    </Pressable>
  );
}

/** « Déconnecter tous les autres appareils » — contour rouge, fond vide. */
export function BoutonDestructifContour({
  texte,
  aide,
  actif,
  enCours,
  surAppui,
}: {
  readonly texte: string;
  /** La ligne sous le bouton : « Cet appareil restera connecté. » */
  readonly aide: string;
  readonly actif: boolean;
  readonly enCours: boolean;
  readonly surAppui: () => void;
}) {
  return (
    <View style={styles.blocGlobal}>
      <Pressable
        onPress={surAppui}
        disabled={!actif}
        accessibilityRole="button"
        accessibilityState={{ disabled: !actif, busy: enCours }}
        style={({ pressed }) => [
          styles.contour,
          !actif && styles.contourEteint,
          pressed && actif && styles.presse,
        ]}
      >
        {enCours ? <ActivityIndicator size="small" color={PALETTE.danger} /> : null}
        <Text style={[styles.texteContour, !actif && styles.eteint]}>{texte}</Text>
      </Pressable>
      {/*
       * La phrase est sous le bouton, pas dedans : le libellé dit ce qu'on
       * coupe, cette ligne dit ce qu'on GARDE. C'est la réassurance qui fait
       * qu'on ose appuyer.
       */}
      <Text style={styles.aide}>{aide}</Text>
    </View>
  );
}

/** Le bouton plein du dialogue de confirmation — le seul rouge plein de l'écran. */
export function BoutonDestructifPlein({
  texte,
  enCours,
  actif,
  surAppui,
}: {
  readonly texte: string;
  readonly enCours: boolean;
  readonly actif: boolean;
  readonly surAppui: () => void;
}) {
  return (
    <Pressable
      onPress={surAppui}
      disabled={!actif}
      accessibilityRole="button"
      accessibilityState={{ disabled: !actif, busy: enCours }}
      style={({ pressed }) => [
        styles.plein,
        !actif && styles.pleinEteint,
        pressed && styles.presse,
      ]}
    >
      {enCours ? <ActivityIndicator size="small" color={PALETTE.texteInverse} /> : null}
      <Text style={styles.textePlein}>{texte}</Text>
    </Pressable>
  );
}

/**
 * « Annuler » — un bouton de texte, jamais un second bouton plein.
 *
 * Deux aplats côte à côte dans un dialogue destructif, c'est une chance sur
 * deux de se tromper. Le retrait doit être aussi atteignable que l'action,
 * mais pas aussi appelant.
 */
export function BoutonTexte({
  texte,
  surAppui,
  actif = true,
}: {
  readonly texte: string;
  readonly surAppui: () => void;
  readonly actif?: boolean;
}) {
  return (
    <Pressable
      onPress={surAppui}
      disabled={!actif}
      accessibilityRole="button"
      accessibilityState={{ disabled: !actif }}
      style={styles.boutonTexte}
    >
      <Text style={[styles.texteNeutre, !actif && styles.eteint]}>{texte}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lien: { minHeight: MIN_TAP_TARGET, justifyContent: 'center' },
  texteLien: { fontSize: 14, fontWeight: '600', color: PALETTE.danger },
  eteint: { color: PALETTE.texteSecondaire },

  blocGlobal: { gap: ESPACE.s, alignItems: 'center' },
  contour: {
    width: '100%',
    height: HAUTEUR_CONTROLE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: ESPACE.s + 2,
    borderRadius: RAYONS.champ,
    borderWidth: 1.5,
    borderColor: PALETTE.danger,
    backgroundColor: PALETTE.fond,
  },
  contourEteint: { borderColor: PALETTE.bordure },
  texteContour: { fontSize: 15, fontWeight: '600', color: PALETTE.danger },
  aide: { fontSize: 12.5, color: PALETTE.texteSecondaire },

  plein: {
    minHeight: MIN_TAP_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: ESPACE.s,
    paddingHorizontal: ESPACE.l,
    borderRadius: RAYONS.champ - 4,
    backgroundColor: PALETTE.danger,
  },
  pleinEteint: { opacity: 0.6 },
  textePlein: { fontSize: 15, fontWeight: '700', color: PALETTE.texteInverse },
  presse: { opacity: 0.88 },

  boutonTexte: {
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: ESPACE.m,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texteNeutre: { fontSize: 15, fontWeight: '500', color: PALETTE.texte },
});
