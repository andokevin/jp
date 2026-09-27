/**
 * Les pièces de choix du profil acheteur — F0.5, design §2
 *
 * Quatre formes, une règle : **la couleur n'est jamais le seul signe**. Une
 * case choisie change de fond ET porte l'état `checked` ; un échantillon choisi
 * porte un anneau ET une coche ; chaque couleur a son nom écrit dessous.
 *
 * Les cibles font 48 × 48 dp au moins partout *(`CIBLE`)* — y compris les
 * échantillons, dont le disque dessiné ne fait que 36.
 */
import { forwardRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { profile } from '@jp/contracts';
import { PROFILE_LABELS, type ScreenLanguage } from '@jp/identite';
import { SWATCHES, SWATCH_RING, swatchCheckColor } from '@jp/ui';

import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import { CIBLE } from '../../verification/theme.js';
import { rangees } from '../vue.js';

// ═══════════════════════════════════════════════════════════════════════════
// La section : un titre qui reçoit le focus, une aide, un message de refus
// ═══════════════════════════════════════════════════════════════════════════

export const Section = forwardRef<
  Text,
  {
    readonly titre: string;
    readonly aide?: string;
    /** Le message sous le titre quand la section est refusée. */
    readonly refus?: string | null;
    readonly surMesure?: (e: LayoutChangeEvent) => void;
    readonly children: ReactNode;
  }
>(function Section({ titre, aide, refus, surMesure, children }, ref) {
  return (
    <View style={styles.section} {...(surMesure ? { onLayout: surMesure } : {})}>
      <Text ref={ref} style={styles.titreSection} accessibilityRole="header">
        {titre.toUpperCase()}
      </Text>
      {aide ? <Text style={styles.aide}>{aide}</Text> : null}
      {refus ? (
        <Text style={styles.refus} accessibilityLiveRegion="polite">
          {refus}
        </Text>
      ) : null}
      {children}
    </View>
  );
});

// ═══════════════════════════════════════════════════════════════════════════
// La grille à choix unique — tailles et pointures
// ═══════════════════════════════════════════════════════════════════════════

export function GrilleChoix<T extends string | number>({
  groupe,
  valeurs,
  choisie,
  colonnes,
  surAppui,
}: {
  /** Le nom du groupe, lu avant chaque case : « Taille du haut, M ». */
  readonly groupe: string;
  readonly valeurs: readonly T[];
  readonly choisie: T | null;
  readonly colonnes: number;
  /** Toucher la case choisie la retire : c'est le réducteur qui le décide. */
  readonly surAppui: (v: T) => void;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={groupe} style={styles.grille}>
      {rangees(valeurs, colonnes).map((rangee) => (
        <View key={String(rangee[0])} style={styles.rangee}>
          {rangee.map((v) => {
            const coche = v === choisie;
            return (
              <Pressable
                key={String(v)}
                onPress={() => surAppui(v)}
                accessibilityRole="radio"
                accessibilityState={{ checked: coche }}
                accessibilityLabel={`${groupe}, ${v}`}
                style={({ pressed }) => [
                  styles.caseGrille,
                  coche && styles.caseCochee,
                  pressed && !coche && styles.casePressee,
                ]}
              >
                <Text style={[styles.texteCase, coche && styles.texteCaseCochee]}>{v}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Les pastilles à choix multiple — styles
// ═══════════════════════════════════════════════════════════════════════════

export function Pastilles<T extends string>({
  valeurs,
  choisies,
  libelle,
  surAppui,
}: {
  readonly valeurs: readonly T[];
  readonly choisies: readonly T[];
  readonly libelle: (v: T) => string;
  readonly surAppui: (v: T) => void;
}) {
  return (
    <View style={styles.pastilles}>
      {valeurs.map((v) => {
        const coche = choisies.includes(v);
        return (
          <Pressable
            key={v}
            onPress={() => surAppui(v)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: coche }}
            accessibilityLabel={libelle(v)}
            style={[styles.pastille, coche && styles.pastilleCochee]}
          >
            {coche ? <Coche couleur={PALETTE.texteInverse} taille={14} /> : null}
            <Text style={[styles.textePastille, coche && styles.textePastilleCochee]}>
              {libelle(v)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Les échantillons — douze couleurs nommées
// ═══════════════════════════════════════════════════════════════════════════

export function Echantillons({
  langue,
  choisies,
  surAppui,
}: {
  readonly langue: ScreenLanguage;
  readonly choisies: readonly profile.Color[];
  readonly surAppui: (c: profile.Color) => void;
}) {
  const t = PROFILE_LABELS[langue];
  return (
    <View style={styles.grille}>
      {rangees(profile.COLORS, 4).map((rangee) => (
        <View key={rangee[0]} style={styles.rangeeEchantillons}>
          {rangee.map((c) => {
            const coche = choisies.includes(c);
            const s = SWATCHES[c];
            return (
              <Pressable
                key={c}
                onPress={() => surAppui(c)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: coche }}
                accessibilityLabel={`${t.sectionColors} : ${t.colors[c]}`}
                style={styles.cibleEchantillon}
              >
                <View style={[styles.anneauChoix, coche && styles.anneauChoixActif]}>
                  <View style={[styles.disque, { backgroundColor: s.hex }]}>
                    {coche ? <Coche couleur={swatchCheckColor(s)} taille={18} /> : null}
                  </View>
                </View>
                <Text style={styles.nomCouleur}>{t.colors[c]}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Les lignes à choix unique — budget, langue (F0.8)
// ═══════════════════════════════════════════════════════════════════════════

export function LignesRadio<K extends string>({
  groupe,
  lignes,
  surAppui,
}: {
  readonly groupe: string;
  readonly lignes: readonly {
    readonly cle: K;
    readonly libelle: string;
    readonly coche: boolean;
    /** F0.8 — la langue DU LIBELLÉ (« Malagasy » se lit en malagasy), iOS seulement. */
    readonly langue?: string;
  }[];
  readonly surAppui: (cle: K) => void;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={groupe}>
      {lignes.map((l) => (
        <Pressable
          key={l.cle}
          onPress={() => surAppui(l.cle)}
          {...(l.langue ? { accessibilityLanguage: l.langue } : {})}
          accessibilityRole="radio"
          accessibilityState={{ checked: l.coche }}
          style={styles.ligneRadio}
        >
          <View style={[styles.rond, l.coche && styles.rondCoche]}>
            {l.coche ? <View style={styles.pointRond} /> : null}
          </View>
          <Text style={styles.texteLigne}>{l.libelle}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Une coche sans cercle, pour les pastilles et les échantillons. */
export function Coche({ couleur, taille }: { readonly couleur: string; readonly taille: number }) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Path
        d="M5 12.5 9.5 17 19 7"
        stroke={couleur}
        strokeWidth={2.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: ESPACE.l, gap: ESPACE.s },
  titreSection: {
    fontSize: 13,
    letterSpacing: 13 * 0.08,
    fontWeight: '600',
    color: PALETTE.texteSecondaire,
  },
  aide: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  refus: { fontSize: 14, lineHeight: 20, color: PALETTE.danger, fontWeight: '500' },
  grille: { gap: ESPACE.s },
  rangee: { flexDirection: 'row', gap: ESPACE.s },
  caseGrille: {
    minWidth: CIBLE,
    minHeight: CIBLE,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.case / 2,
    borderWidth: 1,
    borderColor: PALETTE.texteSecondaire,
    backgroundColor: PALETTE.fond,
  },
  caseCochee: { backgroundColor: PALETTE.texte, borderColor: PALETTE.texte },
  casePressee: { backgroundColor: PALETTE.fondBandeau },
  texteCase: { fontSize: 16, fontWeight: '600', color: PALETTE.texte },
  texteCaseCochee: { color: PALETTE.texteInverse },
  pastilles: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.s },
  pastille: {
    minHeight: CIBLE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYONS.pilule,
    borderWidth: 1,
    borderColor: PALETTE.texteSecondaire,
  },
  pastilleCochee: { backgroundColor: PALETTE.identite, borderColor: PALETTE.identite },
  textePastille: { fontSize: 15, color: PALETTE.texte },
  textePastilleCochee: { color: PALETTE.texteInverse, fontWeight: '600' },
  rangeeEchantillons: { flexDirection: 'row', justifyContent: 'space-between' },
  cibleEchantillon: { minWidth: 72, minHeight: CIBLE, alignItems: 'center', gap: 4 },
  anneauChoix: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 3,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  anneauChoixActif: { borderColor: PALETTE.texte },
  disque: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: SWATCH_RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nomCouleur: { fontSize: 13, color: PALETTE.texte, textAlign: 'center' },
  ligneRadio: { minHeight: CIBLE, flexDirection: 'row', alignItems: 'center', gap: ESPACE.m },
  rond: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: PALETTE.texteSecondaire,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rondCoche: { borderColor: PALETTE.action },
  pointRond: { width: 10, height: 10, borderRadius: 5, backgroundColor: PALETTE.action },
  texteLigne: { flexShrink: 1, fontSize: 16, color: PALETTE.texte },
});
