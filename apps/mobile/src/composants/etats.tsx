/**
 * Les états d'une liste lue sur le réseau — chargement, erreur, hors ligne,
 * vide — et le bouton secondaire qui les accompagne. Revue UX V2.
 *
 * **Pourquoi ici.** Le fil, « Mes abonnements », « Mes abonnées », « Mes
 * directs », le direct, le panneau du direct et la découverte écrivaient
 * chacun leur version : un texte gris « Chargement… », un « Réessayer » tantôt
 * souligné, tantôt framboise, tantôt absent *(heuristique 4 : cohérence)*.
 * Une seule forme, et les quatre états de `@jp/ui` se reconnaissent d'un écran
 * à l'autre.
 *
 * Aucune de ces pièces n'est rouge : un réseau coupé ou un serveur qui ne
 * répond pas ne sont pas une faute de la personne *(règle des bandeaux,
 * F0.2)*. Le hors-ligne porte son icône, l'erreur la sienne *(R-Z1)*.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MIN_TAP_TARGET } from '@jp/ui';

import { IconeAlerteCercle, IconeSansReseau } from './icones.js';
import { SquelettesLignes } from './liste.js';
import { ESPACE, PALETTE, RAYONS } from './theme.js';

/**
 * Le chargement : des rangées grises (pas de tourniquet, voir `liste.tsx`),
 * annoncées au lecteur d'écran par le mot de la langue de l'écran.
 */
export function EtatChargement({
  texte,
  lignes = 3,
}: {
  readonly texte: string;
  readonly lignes?: number;
}) {
  return (
    <View accessible accessibilityLabel={texte} accessibilityState={{ busy: true }}>
      <SquelettesLignes combien={lignes} />
    </View>
  );
}

/**
 * L'échec d'une lecture : la phrase, puis « Réessayer » — toujours présent,
 * toujours au même endroit *(heuristique 9 : se relever d'une erreur)*.
 */
export function EtatErreur({
  texte,
  horsLigne,
  reessayer,
  surReessayer,
}: {
  readonly texte: string;
  /** Hors ligne : l'icône du réseau coupé ; sinon le cercle d'alerte, en gris. */
  readonly horsLigne: boolean;
  readonly reessayer: string;
  readonly surReessayer: () => void;
}) {
  return (
    <View style={styles.carte} accessibilityLiveRegion="polite">
      <View style={styles.ligne}>
        {horsLigne ? (
          <IconeSansReseau taille={18} couleur={PALETTE.texte} />
        ) : (
          <IconeAlerteCercle taille={18} couleur={PALETTE.texte} />
        )}
        <Text style={styles.texte}>{texte}</Text>
      </View>
      <BoutonSecondaire libelle={reessayer} surAppui={surReessayer} />
    </View>
  );
}

/**
 * Une liste vide : ce qui manque, et ce qu'on peut faire pour la remplir
 * *(heuristique 10 : l'écran vide est l'aide)*.
 */
export function EtatVide({
  titre,
  aide,
  action,
}: {
  readonly titre: string;
  readonly aide?: string;
  readonly action?: { readonly libelle: string; readonly surAppui: () => void };
}) {
  return (
    <View style={styles.vide}>
      <Text style={styles.videTitre}>{titre}</Text>
      {aide ? <Text style={styles.videAide}>{aide}</Text> : null}
      {action ? <BoutonSecondaire libelle={action.libelle} surAppui={action.surAppui} /> : null}
    </View>
  );
}

/**
 * Le bouton secondaire : contour, fond vide, pleine largeur d'une colonne.
 * Dans une rangée, l'appelant l'enveloppe d'une vue `flex: 1`.
 *
 * Framboise pour une action ordinaire *(D-22)* ; rouge pour une action qui
 * détruit, jamais l'inverse *(F0.2, `boutons.tsx`)*. `accessibilityLabel` sert
 * quand le libellé visible porte un pictogramme (« ⚡ ») que le lecteur d'écran
 * lirait mot pour mot.
 */
export function BoutonSecondaire({
  libelle,
  surAppui,
  ton = 'action',
  actif = true,
  accessibilityLabel,
}: {
  readonly libelle: string;
  readonly surAppui: () => void;
  readonly ton?: 'action' | 'neutre' | 'danger';
  readonly actif?: boolean;
  readonly accessibilityLabel?: string;
}) {
  const couleur =
    ton === 'danger' ? PALETTE.danger : ton === 'neutre' ? PALETTE.texte : PALETTE.action;
  return (
    <Pressable
      onPress={surAppui}
      disabled={!actif}
      accessibilityRole="button"
      accessibilityState={{ disabled: !actif }}
      {...(accessibilityLabel ? { accessibilityLabel } : {})}
      style={({ pressed }) => [
        styles.secondaire,
        { borderColor: actif ? couleur : PALETTE.bordure },
        pressed && actif && styles.presse,
      ]}
    >
      <Text
        style={[styles.secondaireTexte, { color: actif ? couleur : PALETTE.texteSecondaire }]}
        numberOfLines={2}
      >
        {libelle}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  carte: {
    gap: ESPACE.s + 4,
    padding: ESPACE.m,
    marginVertical: ESPACE.s,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  ligne: { flexDirection: 'row', alignItems: 'flex-start', gap: ESPACE.s },
  texte: { flex: 1, fontSize: 15, lineHeight: 22, color: PALETTE.texte },

  vide: { gap: ESPACE.s, paddingVertical: ESPACE.l },
  videTitre: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: PALETTE.texte },
  videAide: { fontSize: 15, lineHeight: 22, color: PALETTE.texteSecondaire },

  secondaire: {
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: ESPACE.m,
    paddingVertical: ESPACE.s,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.carte,
    borderWidth: 1.5,
    backgroundColor: PALETTE.fond,
  },
  secondaireTexte: { fontSize: 15, lineHeight: 20, fontWeight: '600', textAlign: 'center' },
  presse: { backgroundColor: PALETTE.fondBandeau },
});
