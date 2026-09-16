/**
 * Les rangées de liste — F0.2
 *
 * **Le libellé d'appareil est rendu comme du CONTENU, jamais comme un texte de
 * l'application** *(décision D6)*. Le vrai risque n'est pas l'injection —
 * React Native échappe déjà — c'est l'usurpation d'affichage : un appareil
 * nommé « Session officielle JP — ne pas supprimer » trompe la personne qui
 * lit la liste. D'où deux précautions visibles ici :
 *
 *   · le libellé est tronqué sur UNE ligne (`numberOfLines`), donc il ne peut
 *     pas pousser le reste de la rangée hors de l'écran ni se faire passer
 *     pour un paragraphe de l'application ;
 *   · l'action qui l'accompagne — « Déconnecter » ou le badge — occupe une
 *     place fixe à droite, qu'aucun nom ne peut lui prendre.
 *
 * La hauteur minimale suit `listRow` de `@jp/ui` : une rangée touchable ne
 * descend jamais sous la cible tactile, même quand son contenu tiendrait dans
 * moins.
 */
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { listRow, MIN_TAP_TARGET } from '@jp/ui';

import { IconeCoche, IconeOrdinateur, IconeTelephone } from './icones.js';
import { ESPACE, PALETTE, RAYONS } from './theme.js';

const RANGEE = listRow({ touchable: true });

export function LigneAppareil({
  appareil,
  activite,
  navigateur,
  action,
}: {
  readonly appareil: string;
  readonly activite: string;
  readonly navigateur: boolean;
  /** Le badge « Cet appareil » ou le lien « Déconnecter » — jamais les deux. */
  readonly action: ReactNode;
}) {
  const Icone = navigateur ? IconeOrdinateur : IconeTelephone;
  return (
    <View style={styles.rangee}>
      <View style={styles.vignette}>
        <Icone taille={19} couleur={PALETTE.texteSecondaire} />
      </View>
      <View style={styles.textes}>
        {/*
         * `numberOfLines={1}` n'est pas une coquetterie de mise en page : un
         * nom de 64 caractères — la limite du serveur — tiendrait sur trois
         * lignes d'un écran de 360 dp et repousserait l'action hors de vue.
         */}
        <Text style={styles.nom} numberOfLines={1} ellipsizeMode="tail">
          {appareil}
        </Text>
        <Text style={styles.activite} numberOfLines={1}>
          {activite}
        </Text>
      </View>
      <View style={styles.action}>{action}</View>
    </View>
  );
}

/**
 * Le badge « Cet appareil ».
 *
 * Vert ET coché : le vert seul ne dirait rien à qui ne le distingue pas
 * *(R-Z1)*, et cette pastille est le seul repère qui empêche de couper la
 * session qu'on est en train d'utiliser.
 */
export function BadgeCetAppareil({ texte }: { readonly texte: string }) {
  return (
    <View style={styles.badge}>
      <IconeCoche taille={13} couleur={PALETTE.succes} />
      <Text style={styles.badgeTexte}>{texte}</Text>
    </View>
  );
}

/**
 * Le squelette de chargement — des rangées grises, **sans tourniquet**.
 *
 * La maquette le dit et le terrain le confirme : un tourniquet au centre d'un
 * écran vide donne l'impression que rien n'arrive, là où des rangées grises
 * annoncent la forme de ce qui vient. Elles occupent exactement la place des
 * vraies, donc la liste ne saute pas quand elle arrive.
 */
export function SquelettesLignes({ combien }: { readonly combien: number }) {
  return (
    <View accessibilityRole="progressbar">
      {Array.from({ length: combien }, (_, i) => (
        <View key={i} style={styles.rangee}>
          <View style={styles.vignette} />
          <View style={styles.textes}>
            <View style={[styles.barre, styles.barreLongue]} />
            <View style={[styles.barre, styles.barreCourte]} />
          </View>
          <View style={[styles.barre, styles.barreAction]} />
        </View>
      ))}
    </View>
  );
}

/** Le trait entre deux rangées. Une `View`, pas une bordure : elle ne déborde pas la vignette. */
export function Separateur() {
  return <View style={styles.separateur} />;
}

const styles = StyleSheet.create({
  rangee: {
    minHeight: Math.max(RANGEE.minHeight, 56),
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.s + 4,
    paddingVertical: ESPACE.s + 2,
  },
  vignette: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.champ - 4,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    backgroundColor: PALETTE.fondBandeau,
  },
  textes: { flex: 1, gap: 2 },
  nom: { fontSize: 15, fontWeight: '600', color: PALETTE.texte },
  activite: { fontSize: 12.5, color: PALETTE.texteSecondaire },
  // Une largeur MINIMALE réservée : le nom de l'appareil ne peut pas manger
  // la place de l'action, quoi qu'il contienne.
  action: { minWidth: 92, alignItems: 'flex-end' },

  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RAYONS.pilule,
    backgroundColor: PALETTE.fondSucces,
  },
  badgeTexte: { fontSize: 12, fontWeight: '600', color: PALETTE.succes },

  barre: { height: 11, borderRadius: 5, backgroundColor: PALETTE.fondBandeau },
  barreLongue: { width: '62%' },
  barreCourte: { width: '38%', height: 9 },
  barreAction: { width: 72, height: 22, borderRadius: RAYONS.pilule },

  separateur: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: PALETTE.bordure,
    marginLeft: 38 + ESPACE.s + 4,
  },
});

/** Exporté pour que l'écran puisse réserver la même hauteur que ses rangées. */
export const HAUTEUR_RANGEE = Math.max(RANGEE.minHeight, MIN_TAP_TARGET, 56);
