/**
 * F1.18 (RF-2) — les mesures du gabarit de la catégorie (design §2) : un
 * dessin au trait numéroté (sans lui, personne ne sait où mesurer « la
 * taille »), puis un champ par point, refus à la frappe hors bornes.
 */
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Circle, Line, Path, Svg, Text as SvgText } from 'react-native-svg';
import { measure } from '@jp/contracts';

import { PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesArticle } from '../libelles.js';
import { saisieCm, type LectureMesures, type SaisieMesures } from '../mesures-vue.js';

const AMBRE = '#FFF4DA';

/** Le trait de chaque gabarit et la place des numéros (repère 120 × 120). */
const DESSINS: Record<
  measure.Gabarit,
  { readonly trait: string; readonly points: Partial<Record<measure.MeasureKey, [number, number]>> }
> = {
  top: {
    trait: 'M40 10 L80 10 L95 30 L85 35 L82 110 L38 110 L35 35 L25 30 Z',
    points: { shoulders: [60, 10], chest: [60, 40], waist: [60, 70], length: [95, 60] },
  },
  child: {
    trait: 'M45 25 L75 25 L88 40 L80 44 L78 100 L42 100 L40 44 L32 40 Z',
    points: { shoulders: [60, 25], chest: [60, 50], waist: [60, 72], length: [90, 65] },
  },
  bottom: {
    trait: 'M35 10 L85 10 L90 110 L65 110 L60 45 L55 110 L30 110 Z',
    points: { waist: [60, 10], hips: [60, 30], length: [98, 60] },
  },
  shoes: {
    trait: 'M15 80 L90 80 Q108 80 105 65 L80 55 L55 40 L25 40 Q15 40 15 60 Z',
    points: { length: [60, 95] },
  },
};

function Dessin({ g }: { readonly g: measure.Gabarit }) {
  const d = DESSINS[g];
  const points = measure.pointsDe(g);
  return (
    <Svg
      width={140}
      height={140}
      viewBox="0 0 120 120"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={d.trait} stroke={PALETTE.texte} strokeWidth={2} fill="none" />
      {g === 'shoes' ? (
        <Line x1={15} y1={88} x2={105} y2={88} stroke={PALETTE.texteSecondaire} strokeWidth={1} />
      ) : null}
      {points.map((k) => {
        const [x, y] = d.points[k]!;
        return <Circle key={k} cx={x} cy={y} r={7} fill={PALETTE.texte} />;
      })}
      {points.map((k, i) => {
        const [x, y] = d.points[k]!;
        return (
          <SvgText
            key={`n-${k}`}
            x={x}
            y={y + 3}
            fontSize={9}
            fontWeight="bold"
            fill={PALETTE.fond}
            textAnchor="middle"
          >
            {String(i + 1)}
          </SvgText>
        );
      })}
    </Svg>
  );
}

export function SaisieMesures(props: {
  readonly l: LibellesArticle;
  readonly categoryId: string | null;
  readonly saisie: SaisieMesures;
  readonly lecture: LectureMesures;
  readonly actif: boolean;
  readonly surSaisie: (s: SaisieMesures) => void;
}) {
  const { l } = props;
  const g = measure.gabaritDe(props.categoryId);
  if (!props.categoryId) return <Text style={styles.aide}>{l.mesuresSansCategorie}</Text>;
  // Catégorie sans mesure (accessoires, beauté) : la section n'existe pas —
  // sauf si des mesures tapées vont être retirées (revue : le dire).
  if (!g) {
    return props.lecture.perdus.length > 0 ? (
      <Text style={styles.erreur} accessibilityRole="alert">
        {l.mesuresRetirees}
      </Text>
    ) : null;
  }
  const bornes: Partial<Record<measure.MeasureKey, measure.Borne>> = measure.GABARITS[g];
  return (
    <View style={styles.bloc}>
      <View style={styles.tete}>
        <Text style={styles.titre}>{l.mesures}</Text>
        <Text style={styles.puce}>{l.recommande}</Text>
      </View>
      <View style={styles.dessin}>
        <Dessin g={g} />
      </View>
      <View style={styles.champs}>
        {measure.pointsDe(g).map((k, i) => {
          const b = bornes[k]!;
          const faute = props.lecture.fautes[k];
          const entre = l.entre.replace('{min}', String(b.min)).replace('{max}', String(b.max));
          return (
            <View key={k} style={styles.champ}>
              <Text style={styles.libelle}>
                {i + 1} {l.points[k]}
              </Text>
              <View style={[styles.boite, faute && styles.fautive]}>
                <TextInput
                  value={props.saisie[k] ?? ''}
                  onChangeText={(t) => props.surSaisie({ ...props.saisie, [k]: saisieCm(t) })}
                  keyboardType="number-pad"
                  editable={props.actif}
                  accessibilityLabel={`${l.points[k]}, ${entre}`}
                  style={styles.saisie}
                  placeholder="—"
                  placeholderTextColor={PALETTE.texteSecondaire}
                />
                <Text style={styles.unite} importantForAccessibility="no">
                  cm
                </Text>
              </View>
              {faute ? (
                <Text style={styles.erreur} accessibilityRole="alert">
                  {entre}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
      {props.lecture.perdus.length > 0 ? (
        <Text style={styles.erreur} accessibilityRole="alert">
          {l.mesuresRetirees}
        </Text>
      ) : null}
      <View style={styles.carteAmbre}>
        <Text style={styles.texte}>{l.mesuresAide}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: 12 },
  tete: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titre: { fontSize: 13, fontWeight: '700', color: PALETTE.texteSecondaire },
  puce: {
    fontSize: 12,
    color: PALETTE.texteSecondaire,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RAYONS.pilule,
    backgroundColor: PALETTE.fondBandeau,
  },
  dessin: { alignItems: 'center' },
  champs: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  champ: { width: '46%', gap: 4 },
  libelle: { fontSize: 14, color: PALETTE.texte, fontWeight: '600' },
  boite: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: RAYONS.champ,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  fautive: { borderColor: PALETTE.danger, borderWidth: 2 },
  saisie: { flex: 1, fontSize: 16, color: PALETTE.texte },
  unite: { fontSize: 15, color: PALETTE.texteSecondaire },
  erreur: { fontSize: 13, color: PALETTE.danger },
  carteAmbre: { padding: 12, borderRadius: RAYONS.carte, backgroundColor: AMBRE },
  texte: { fontSize: 14, lineHeight: 20, color: PALETTE.texte },
  aide: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
});
