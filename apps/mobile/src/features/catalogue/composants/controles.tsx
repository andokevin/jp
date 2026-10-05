/**
 * Les petites pièces des écrans du catalogue — F1.1, design §2 et §3
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { UNIVERSES } from '@jp/contracts';

import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';

/** Un titre de bloc, petites capitales grises. */
export function Libelle({ texte }: { readonly texte: string }) {
  return (
    <Text style={styles.libelle} accessibilityRole="header">
      {texte.toUpperCase()}
    </Text>
  );
}

/** Les univers OUVERTS du contrat (R-Y1) : le serveur relit l'état en base. */
export const UNIVERS_OUVERTS = UNIVERSES.filter((u) => u.open).map((u) => ({
  key: u.key,
  tab: u.tab,
}));
export type UniversOuvert = (typeof UNIVERS_OUVERTS)[number]['key'];

/** Design §2 — deux pastilles si plus d'un univers est ouvert ; rien sinon. */
export function ChoixUnivers({
  titre,
  valeur,
  surChoix,
}: {
  readonly titre: string;
  readonly valeur: string;
  readonly surChoix: (cle: UniversOuvert) => void;
}) {
  if (UNIVERS_OUVERTS.length < 2) return null;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={titre} style={styles.pastilles}>
      {UNIVERS_OUVERTS.map((u) => {
        const coche = u.key === valeur;
        return (
          <Pressable
            key={u.key}
            onPress={() => surChoix(u.key)}
            accessibilityRole="radio"
            accessibilityState={{ checked: coche }}
            style={[styles.pastille, coche && styles.pastilleCochee]}
          >
            <Text style={[styles.textePastille, coche && styles.textePastilleCochee]}>{u.tab}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Design §3 — le compteur « − 1 + » de la création express, 56 de haut. */
export function Compteur({
  libelle,
  valeur,
  min,
  max,
  surChange,
}: {
  readonly libelle: string;
  readonly valeur: number;
  readonly min: number;
  readonly max: number;
  readonly surChange: (n: number) => void;
}) {
  return (
    <View
      style={styles.compteur}
      accessibilityRole="adjustable"
      accessibilityLabel={libelle}
      accessibilityValue={{ min, max, now: valeur }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) =>
        surChange(
          e.nativeEvent.actionName === 'increment'
            ? Math.min(max, valeur + 1)
            : Math.max(min, valeur - 1),
        )
      }
    >
      <Pressable
        onPress={() => surChange(Math.max(min, valeur - 1))}
        disabled={valeur <= min}
        style={styles.bouton}
        importantForAccessibility="no"
      >
        <Text style={[styles.signe, valeur <= min && styles.eteint]}>−</Text>
      </Pressable>
      <Text style={styles.valeur}>{valeur}</Text>
      <Pressable
        onPress={() => surChange(Math.min(max, valeur + 1))}
        disabled={valeur >= max}
        style={styles.bouton}
        importantForAccessibility="no"
      >
        <Text style={[styles.signe, valeur >= max && styles.eteint]}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  libelle: {
    marginTop: ESPACE.l,
    marginBottom: ESPACE.s,
    fontSize: 13,
    letterSpacing: 13 * 0.08,
    fontWeight: '600',
    color: PALETTE.texteSecondaire,
  },
  pastilles: { flexDirection: 'row', gap: ESPACE.s, marginTop: ESPACE.s },
  pastille: {
    minHeight: 48,
    paddingHorizontal: ESPACE.m,
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1,
    borderColor: PALETTE.texteSecondaire,
  },
  pastilleCochee: { backgroundColor: PALETTE.texte, borderColor: PALETTE.texte },
  textePastille: { fontSize: 15, color: PALETTE.texte },
  textePastilleCochee: { color: PALETTE.texteInverse, fontWeight: '600' },
  compteur: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 56,
    borderRadius: RAYONS.champ,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  bouton: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  signe: { fontSize: 24, color: PALETTE.texte },
  eteint: { color: PALETTE.texteSecondaire },
  valeur: { fontSize: 20, fontWeight: '600', color: PALETTE.texte },
});
