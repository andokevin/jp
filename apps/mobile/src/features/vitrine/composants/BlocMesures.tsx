/**
 * F1.18 — le bloc « Mesures » de la fiche publique (design §4) : dépliable,
 * fermé par défaut ; une ligne par point ; la bande de comparaison au
 * profil, calculée ICI avec la fonction du contrat (D2) — les mesures de
 * l'acheteuse ne quittent pas son téléphone.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { measure } from '@jp/contracts';

import { PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesVitrine } from '../libelles.js';

const FONDS: Record<measure.Verdict, string> = {
  proche: '#E3F4EA',
  plus_petit: '#FFF4DA',
  plus_grand: PALETTE.fondBandeau,
};

export function BlocMesures(props: {
  readonly l: LibellesVitrine;
  readonly mesures: measure.Measurements;
  readonly corps: measure.MesuresCorps | null;
  /** Revue — un vêtement d'enfant ne se compare pas au corps de l'acheteuse. */
  readonly categoryId: string | null;
}) {
  const { l, mesures } = props;
  const [ouvert, setOuvert] = useState(false);
  const comparaison = measure.comparerMesures(
    mesures,
    props.corps,
    measure.gabaritDe(props.categoryId),
  );
  return (
    <View style={styles.carte}>
      <Pressable
        onPress={() => setOuvert((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: ouvert }}
        style={styles.tete}
      >
        <Text style={styles.titre}>{l.mesures}</Text>
        <Text style={styles.chevron} importantForAccessibility="no">
          {ouvert ? '▴' : '▾'}
        </Text>
      </Pressable>
      {ouvert ? (
        <View style={styles.corps}>
          {measure.MEASURE_KEYS.filter((k) => mesures[k] !== undefined).map((k) => (
            <View key={k} style={styles.ligne} accessible>
              <Text style={styles.texte}>{l.points[k]}</Text>
              <Text style={styles.valeur}>{mesures[k]} cm</Text>
            </View>
          ))}
          {comparaison ? (
            <View
              style={[styles.bande, { backgroundColor: FONDS[comparaison.verdict] }]}
              accessible
            >
              <Text style={styles.verdict}>
                {comparaison.verdict === 'proche' ? '✓ ' : ''}
                {l.verdicts[comparaison.verdict]}
              </Text>
              {comparaison.lignes.map((c) => (
                <Text key={c.cle} style={styles.gris}>
                  {l.votre[c.cle].replace('{n}', String(c.vous))}
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  carte: { borderRadius: RAYONS.carte, borderWidth: 1, borderColor: PALETTE.bordure },
  tete: {
    minHeight: 48,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titre: { fontSize: 13, fontWeight: '700', color: PALETTE.texteSecondaire },
  chevron: { fontSize: 16, color: PALETTE.texte },
  corps: { paddingHorizontal: 12, paddingBottom: 12, gap: 8 },
  ligne: { flexDirection: 'row', justifyContent: 'space-between' },
  texte: { fontSize: 15, color: PALETTE.texte },
  valeur: { fontSize: 15, fontWeight: '600', color: PALETTE.texte },
  bande: { padding: 10, gap: 2, borderRadius: RAYONS.carte },
  verdict: { fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  gris: { fontSize: 13, color: PALETTE.texteSecondaire },
});
