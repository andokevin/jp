/**
 * Les blocs de « Mon compte » — F0.11, d'après docs/design/F0.11-suppression.md
 *
 * Chacun porte une règle du design, et aucun n'en invente :
 *
 *   · **fond gris, bord gauche coloré, texte sombre** pour les deux cartes
 *     (D-8). L'ambre ne porte JAMAIS de texte : `warning` sur le gris des cartes
 *     fait 4,48:1, sous le seuil. Il colore le bord et le cadenas, rien d'autre ;
 *   · **les deux cartes se distinguent aussi par l'icône** (✕ ou cadenas) :
 *     rouge et ambre n'ont que 1,31:1 entre eux, un daltonien ne les séparerait
 *     pas à la couleur *(R-Z1)* ;
 *   · **le bouton destructif désactivé est gris, pas rouge pâli** (D-9), et
 *     pressé il fonce (`dangerPressed`, D-10) au lieu de pâlir.
 */
import { forwardRef, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { badge, COLORS, MIN_TAP_TARGET, RADIUS, SPACING, TYPOGRAPHY, listRow } from '@jp/ui';
import type { ConsequenceLine } from '@jp/identite';

import { IconeCadenas, IconeCroix } from '../../../composants/icones.js';
import { Coche } from '../../profil/composants/choix.js';
import { HAUTEUR_CONTROLE, PALETTE } from '../../../composants/theme.js';

const LIGNE = listRow({ touchable: true });

// ═══════════════════════════════════════════════════════════════════════════
// A — pastille, lignes
// ═══════════════════════════════════════════════════════════════════════════

/** Surtitre + pastille, lus d'un trait : « État du compte : Désactivé ». */
export function PastilleEtat({
  surtitre,
  libelle,
  ton,
}: {
  readonly surtitre: string;
  readonly libelle: string;
  readonly ton: 'success' | 'neutral' | 'danger';
}) {
  const b = badge(ton, libelle);
  return (
    <View accessible accessibilityLabel={`${surtitre} : ${libelle}`} style={styles.etat}>
      <Text style={styles.surtitre}>{surtitre}</Text>
      <View style={[styles.pastille, { backgroundColor: b.background, borderRadius: b.radius }]}>
        <Text style={[styles.pastilleTexte, { color: b.textColor }]}>{b.text}</Text>
      </View>
    </View>
  );
}

export function LigneReglage({
  titre,
  aide,
  danger,
  surAppui,
}: {
  readonly titre: string;
  readonly aide: string;
  readonly danger?: boolean;
  readonly surAppui: () => void;
}) {
  return (
    <Pressable
      onPress={surAppui}
      accessibilityRole="button"
      accessibilityLabel={`${titre}. ${aide}`}
      style={({ pressed }) => [styles.ligne, pressed && styles.lignePressee]}
    >
      <View style={styles.ligneTextes}>
        <Text style={[styles.ligneTitre, danger && styles.texteDanger]}>{titre}</Text>
        <Text style={styles.ligneAide}>{aide}</Text>
      </View>
      <Text style={styles.chevron} importantForAccessibility="no">
        ›
      </Text>
    </Pressable>
  );
}

/** Une barre de squelette : on montre la forme, pas un tourniquet. */
export function Barre({
  largeur,
  hauteur,
}: {
  readonly largeur: number | `${number}%`;
  readonly hauteur: number;
}) {
  return <View style={[styles.barre, { width: largeur, height: hauteur }]} />;
}

// ═══════════════════════════════════════════════════════════════════════════
// C — cartes
// ═══════════════════════════════════════════════════════════════════════════

export function CarteConsequences({
  titre,
  lignes,
}: {
  readonly titre: string;
  readonly lignes: readonly ConsequenceLine[];
}) {
  return (
    <View style={[styles.carte, styles.carteDanger]}>
      <Text style={styles.carteTitre} accessibilityRole="header">
        {titre}
      </Text>
      {lignes.map((l) => (
        <View key={l.key} style={styles.consequence}>
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <IconeCroix taille={20} couleur={COLORS.danger} />
          </View>
          <Text style={styles.consequenceTexte}>
            {l.amount ? <TexteAvecMontant texte={l.text} montant={l.amount} /> : l.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Le montant en gras, au milieu de la phrase, sans découper la traduction. */
function TexteAvecMontant({
  texte,
  montant,
}: {
  readonly texte: string;
  readonly montant: string;
}) {
  const i = texte.indexOf(montant);
  if (i < 0) return <>{texte}</>;
  return (
    <>
      {texte.slice(0, i)}
      <Text style={styles.montant}>{montant}</Text>
      {texte.slice(i + montant.length)}
    </>
  );
}

export function CarteBlocage({
  titre,
  corps,
  lien,
  surAppui,
}: {
  readonly titre?: string;
  readonly corps: string;
  readonly lien?: string;
  readonly surAppui?: () => void;
}) {
  return (
    <View style={[styles.carte, styles.carteBlocage]}>
      <View style={styles.blocageTete} accessibilityRole="summary">
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <IconeCadenas taille={20} couleur={COLORS.warning} />
        </View>
        <View style={styles.blocageTextes}>
          {titre ? <Text style={styles.carteTitre}>{titre}</Text> : null}
          <Text style={styles.carteCorps}>{corps}</Text>
        </View>
      </View>
      {lien && surAppui ? <Lien texte={lien} surAppui={surAppui} /> : null}
    </View>
  );
}

/**
 * Un lien texte framboise souligné, cible 48 de haut.
 *
 * `role` : `'link'` quand il MÈNE ailleurs, `'button'` quand il AGIT sur
 * l'écran (« Réessayer », « Afficher plus ») — le lecteur d'écran annonce
 * l'un ou l'autre, et la personne s'attend à changer d'écran ou non.
 */
export function Lien({
  texte,
  surAppui,
  centre,
  role = 'link',
}: {
  readonly texte: string;
  readonly surAppui: () => void;
  readonly centre?: boolean;
  readonly role?: 'link' | 'button';
}) {
  return (
    <Pressable
      onPress={surAppui}
      accessibilityRole={role}
      style={[styles.lien, centre && styles.lienCentre]}
    >
      <Text style={styles.lienTexte}>{texte}</Text>
    </Pressable>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// C — le bouton destructif
// ═══════════════════════════════════════════════════════════════════════════

/**
 * « Supprimer définitivement ».
 *
 * **Il reste focalisable désactivé** *(design §6)* : le lecteur d'écran le
 * trouve et entend pourquoi il ne s'active pas (`indice`). Un bouton
 * désactivé qui disparaît de l'ordre de lecture laisse chercher la suite.
 */
export const BoutonDestructif = forwardRef<
  View,
  {
    readonly libelle: string;
    readonly libelleAttente: string;
    readonly indice: string;
    readonly actif: boolean;
    readonly enCours: boolean;
    readonly surAppui: () => void;
  }
>(function BoutonDestructif({ libelle, libelleAttente, indice, actif, enCours, surAppui }, ref) {
  const eteint = !actif || enCours;
  return (
    <Pressable
      ref={ref}
      onPress={eteint ? undefined : surAppui}
      accessibilityRole="button"
      accessibilityState={{ disabled: eteint, busy: enCours }}
      {...(!actif && !enCours ? { accessibilityHint: indice } : {})}
      style={({ pressed }) => [
        styles.destructif,
        eteint
          ? styles.destructifEteint
          : pressed
            ? styles.destructifPresse
            : styles.destructifActif,
      ]}
    >
      {enCours ? <ActivityIndicator size="small" color={PALETTE.texteSecondaire} /> : null}
      <Text style={[styles.destructifTexte, eteint && styles.destructifTexteEteint]}>
        {enCours ? libelleAttente : libelle}
      </Text>
    </Pressable>
  );
});

/** Le message sous un bouton : région vivante polie. */
export function MessageSous({
  texte,
  discret,
}: {
  readonly texte: string;
  readonly discret?: boolean;
}) {
  return (
    <Text
      style={[styles.message, discret ? styles.messageDiscret : styles.texteDanger]}
      accessibilityLiveRegion="polite"
    >
      {texte}
    </Text>
  );
}

/**
 * La ligne à bascule — F0.9 (design §2). Toute la ligne est la cible (≥ 72 dp) ;
 * la bascule est dessinée avec les jetons plutôt que le `Switch` natif, dont la
 * cible fait moins de 48 dp sur Android et dont la piste éteinte d'iOS reste
 * sous 3:1. L'état se lit par quatre signes : place du bouton, piste pleine ou
 * vide, coche, graisse du titre. Aucune animation : le bouton change de côté en
 * une image, sans saccade sur un téléphone d'entrée de gamme.
 */
export function LigneBascule({
  titre,
  aide,
  active,
  surAppui,
}: {
  readonly titre: string;
  readonly aide: string;
  readonly active: boolean;
  readonly surAppui: () => void;
}) {
  return (
    <Pressable
      onPress={surAppui}
      accessibilityRole="switch"
      accessibilityState={{ checked: active }}
      accessibilityLabel={titre}
      accessibilityHint={aide}
      style={({ pressed }) => [styles.bascule, pressed && styles.lignePressee]}
    >
      <View style={styles.ligneTextes}>
        <Text style={[styles.ligneTitre, active && styles.gras]}>{titre}</Text>
        <Text style={styles.ligneAide}>{aide}</Text>
      </View>
      <View style={[styles.piste, active ? styles.pisteActive : styles.pisteInactive]}>
        <View style={[styles.bouton, active ? styles.boutonActif : styles.boutonInactif]}>
          {active ? <Coche taille={12} couleur={COLORS.text} /> : null}
        </View>
      </View>
    </Pressable>
  );
}

/** Une puce ronde de 8 dp et sa phrase — les trois points de B. */
export function Point({ children }: { readonly children: ReactNode }) {
  return (
    <View style={styles.point}>
      <View style={styles.puce} importantForAccessibility="no" />
      <Text style={styles.pointTexte}>{children}</Text>
    </View>
  );
}

const corps = { fontSize: TYPOGRAPHY.body.size, lineHeight: TYPOGRAPHY.body.lineHeight };
const petit = { fontSize: TYPOGRAPHY.small.size, lineHeight: TYPOGRAPHY.small.lineHeight };

const styles = StyleSheet.create({
  etat: { marginTop: SPACING.l, gap: SPACING.s, alignItems: 'flex-start' },
  surtitre: { ...petit, letterSpacing: 13 * 0.08, color: PALETTE.texteSecondaire },
  pastille: { paddingHorizontal: 12, paddingVertical: 4 },
  pastilleTexte: { ...petit, fontWeight: '600' },

  ligne: {
    minHeight: LIGNE.minHeight,
    paddingVertical: LIGNE.paddingVertical + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.s,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: LIGNE.separator,
  },
  lignePressee: { backgroundColor: COLORS.backgroundSecondary },
  ligneTextes: { flex: 1, gap: 2 },
  ligneTitre: { ...corps, color: PALETTE.texte },
  ligneAide: { ...petit, color: PALETTE.texteSecondaire },
  chevron: { fontSize: 26, color: PALETTE.texteSecondaire },
  texteDanger: { color: COLORS.danger },

  barre: { borderRadius: RADIUS.small, backgroundColor: COLORS.backgroundSecondary },

  carte: {
    marginTop: SPACING.m,
    padding: 14,
    gap: SPACING.s,
    borderLeftWidth: 4,
    borderRadius: 10,
    backgroundColor: COLORS.backgroundSecondary,
  },
  carteDanger: { borderLeftColor: COLORS.danger },
  carteBlocage: { borderLeftColor: COLORS.warning },
  carteTitre: { ...corps, fontWeight: '700', color: PALETTE.texte },
  carteCorps: { ...corps, color: PALETTE.texte },
  consequence: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.s },
  consequenceTexte: { ...corps, flex: 1, color: PALETTE.texte },
  montant: { fontWeight: '700', color: COLORS.amount },
  blocageTete: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.s },
  blocageTextes: { flex: 1, gap: 4 },

  lien: { minHeight: MIN_TAP_TARGET, justifyContent: 'center' },
  lienCentre: { alignItems: 'center' },
  lienTexte: { ...corps, color: PALETTE.action, textDecorationLine: 'underline' },

  destructif: {
    height: HAUTEUR_CONTROLE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: RADIUS.medium,
    borderWidth: 1,
  },
  destructifActif: { backgroundColor: COLORS.danger, borderColor: COLORS.danger },
  destructifPresse: { backgroundColor: COLORS.dangerPressed, borderColor: COLORS.dangerPressed },
  destructifEteint: { backgroundColor: COLORS.backgroundSecondary, borderColor: COLORS.border },
  destructifTexte: { fontSize: 16, fontWeight: '600', color: COLORS.textInverse },
  destructifTexteEteint: { color: PALETTE.texteSecondaire },

  message: { ...petit, marginTop: SPACING.s },
  messageDiscret: { color: PALETTE.texteSecondaire },

  bascule: {
    minHeight: 72,
    paddingVertical: SPACING.m,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.m,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
  },
  gras: { fontWeight: '700' },
  piste: {
    flexShrink: 0,
    width: 52,
    height: 32,
    borderRadius: RADIUS.round,
    padding: 4,
    justifyContent: 'center',
  },
  pisteInactive: {
    borderWidth: 2,
    borderColor: COLORS.textSecondary,
    backgroundColor: COLORS.background,
  },
  pisteActive: { backgroundColor: COLORS.text },
  bouton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Inactif : à gauche. 2 dp de contour pris sur la marge de 4.
  boutonInactif: { alignSelf: 'flex-start', marginLeft: -2, backgroundColor: COLORS.textSecondary },
  boutonActif: { alignSelf: 'flex-end', backgroundColor: COLORS.textInverse },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: SPACING.m },
  puce: {
    width: 8,
    height: 8,
    marginTop: 8,
    borderRadius: 4,
    backgroundColor: PALETTE.texteSecondaire,
  },
  pointTexte: { ...corps, flex: 1, color: PALETTE.texte },
});
