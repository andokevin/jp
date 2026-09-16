/**
 * Les blocs de la vérification — carte d'avis, étapes, statut, bannière
 *
 * Chacun porte une règle, et aucun n'en invente :
 *
 *   · **la carte d'avis a une bordure de couleur à gauche, pas un aplat.** Un
 *     fond violet ou rouge plein sur un écran d'entrée de gamme en plein
 *     soleil mange le texte qu'il est censé mettre en avant ;
 *   · **un état ne se dit jamais par la couleur seule** *(R-Z1)* : il y a
 *     toujours un pictogramme et un mot ;
 *   · **le violet prouve, le framboise agit** *(`D-22`)*. Le bloc de statut
 *     « en cours » et le badge « Boutique vérifiée » sont violets — ce sont des
 *     preuves ; le bouton dessous est framboise.
 */
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '@jp/ui';

import { ESPACE, PALETTE, RAYONS } from '../../identite/theme.js';

export type Ton = 'preuve' | 'alerte' | 'succes' | 'neutre';

const COULEUR: Readonly<Record<Ton, string>> = {
  preuve: PALETTE.identite,
  alerte: PALETTE.danger,
  succes: COLORS.success,
  neutre: PALETTE.texteSecondaire,
};

/** Le fond très pâle des pastilles. Calculé ? Non : `18` d'opacité en hexadécimal. */
const VOILE = '1A';

/**
 * L'avis encadré — « Ce nom sera comparé à votre pièce ».
 *
 * Il dit une conséquence, pas une consigne. C'est pour ça qu'il est posé sous
 * les deux champs et pas au-dessus : lu avant la saisie, il inquiète ; lu
 * après, il explique ce qui va être fait de ce qu'on vient de taper.
 */
export function CarteAvis({
  texte,
  ton = 'preuve',
}: {
  readonly texte: string;
  readonly ton?: Ton;
}) {
  return (
    <View style={[styles.carte, { borderLeftColor: COULEUR[ton] }]}>
      <Text style={styles.carteTexte}>{texte}</Text>
    </View>
  );
}

/** Une étape numérotée du passage de témoin. La pastille est violette : elle explique, elle n'agit pas. */
export function EtapeNumerotee({
  numero,
  texte,
  eteinte,
}: {
  readonly numero: number;
  readonly texte: string;
  readonly eteinte?: boolean;
}) {
  return (
    <View style={styles.etape}>
      <View style={[styles.puce, eteinte && styles.puceEteinte]}>
        <Text style={[styles.puceTexte, eteinte && styles.puceTexteEteint]}>{numero}</Text>
      </View>
      <Text style={[styles.etapeTexte, eteinte && styles.etapeTexteEteint]}>{texte}</Text>
    </View>
  );
}

/**
 * Le bloc central de l'écran de statut : pictogramme, titre, phrase.
 *
 * `enAttente` remplace le pictogramme par le tourniquet du système — celui-là
 * respecte le réglage « animations réduites » de l'appareil, qu'une animation
 * maison ignorerait.
 */
export function BlocStatut({
  ton,
  symbole,
  titre,
  corps,
  enAttente,
  children,
}: {
  readonly ton: Ton;
  readonly symbole: string;
  readonly titre: string;
  readonly corps: string;
  readonly enAttente?: boolean;
  readonly children?: ReactNode;
}) {
  return (
    <View style={styles.bloc} accessibilityLiveRegion="polite">
      <View style={[styles.vignette, { backgroundColor: `${COULEUR[ton]}${VOILE}` }]}>
        {enAttente ? (
          <ActivityIndicator size="small" color={COULEUR[ton]} />
        ) : (
          <Text style={[styles.symbole, { color: COULEUR[ton] }]}>{symbole}</Text>
        )}
      </View>
      <Text style={[styles.blocTitre, ton === 'alerte' && { color: COULEUR.alerte }]}>{titre}</Text>
      <Text style={styles.blocCorps}>{corps}</Text>
      {children}
    </View>
  );
}

/** Le badge « Boutique vérifiée » — violet, jamais framboise *(`D-22`)*. */
export function BadgeVerifie({ texte }: { readonly texte: string }) {
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeTexte}>✓ {texte}</Text>
    </View>
  );
}

/**
 * La bannière permanente du studio — écran D.
 *
 * **Elle n'est pas flottante et ne se ferme pas.** Une bannière qu'on peut
 * chasser d'un geste disparaît le premier jour, et la boutique découvre trois
 * semaines plus tard qu'elle ne peut pas vendre.
 */
export function BanniereStudio({
  ton,
  titre,
  corps,
  lien,
  surAppui,
}: {
  readonly ton: Exclude<Ton, 'succes' | 'neutre'>;
  readonly titre: string;
  readonly corps: string;
  readonly lien: string;
  readonly surAppui: () => void;
}) {
  return (
    <View style={[styles.banniere, { borderLeftColor: COULEUR[ton] }]} accessibilityRole="summary">
      <View style={styles.banniereTexte}>
        <Text style={[styles.banniereTitre, { color: COULEUR[ton] }]}>{titre}</Text>
        <Text style={styles.banniereCorps}>{corps}</Text>
      </View>
      <Pressable
        onPress={surAppui}
        accessibilityRole="button"
        // La cible fait 48 dp de haut même si le mot en fait 14 : c'est la
        // règle du design system, pas une marge décorative.
        style={styles.banniereLien}
      >
        <Text style={[styles.banniereLienTexte, { color: COULEUR[ton] }]}>{lien}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  carte: {
    marginTop: 18,
    padding: 14,
    borderLeftWidth: 4,
    borderRadius: 10,
    backgroundColor: PALETTE.fondBandeau,
  },
  carteTexte: { fontSize: 13.5, lineHeight: 19, color: PALETTE.texte },

  etape: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 18 },
  puce: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.identite,
  },
  puceEteinte: { backgroundColor: PALETTE.bordure },
  puceTexte: { fontSize: 13, fontWeight: '600', color: PALETTE.texteInverse },
  puceTexteEteint: { color: PALETTE.texteSecondaire },
  etapeTexte: { flex: 1, fontSize: 15, lineHeight: 21, color: PALETTE.texte },
  etapeTexteEteint: { color: PALETTE.texteSecondaire },

  bloc: { alignItems: 'center', marginTop: ESPACE.l, gap: 10 },
  vignette: {
    width: 84,
    height: 84,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbole: { fontSize: 38, lineHeight: 44 },
  blocTitre: { marginTop: 6, fontSize: 21, fontWeight: '600', color: PALETTE.texte },
  blocCorps: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    color: PALETTE.texteSecondaire,
  },

  badge: {
    marginTop: 4,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: RAYONS.pilule,
    backgroundColor: PALETTE.identite,
  },
  badgeTexte: { fontSize: 13, fontWeight: '600', color: PALETTE.texteInverse },

  banniere: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.s,
    padding: 12,
    borderLeftWidth: 4,
    borderRadius: 10,
    backgroundColor: PALETTE.fondBandeau,
  },
  banniereTexte: { flex: 1, gap: 2 },
  banniereTitre: { fontSize: 14, fontWeight: '600' },
  banniereCorps: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
  banniereLien: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'flex-end' },
  banniereLienTexte: { fontSize: 14, fontWeight: '600' },
});
