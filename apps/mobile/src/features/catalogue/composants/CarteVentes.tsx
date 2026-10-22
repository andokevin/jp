/** F1.19 (RC-4, design §4) — « Mes ventes » : la part hors direct en tête, puis les origines. */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { dashboard } from '@jp/contracts';

import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { estHorsLigne } from '../erreur.js';
import type { Charge } from '../hooks/useCatalogue.js';
import type { LibellesArticle } from '../libelles.js';
import { lignesVentes, type LigneVentes } from '../ventes-vue.js';

function Ligne({ v, fort }: { readonly v: LigneVentes; readonly fort?: boolean }) {
  return (
    <View style={styles.ligne} accessible accessibilityLabel={v.lu}>
      <Text style={[styles.texte, fort && styles.fort]}>{v.libelle}</Text>
      <Text style={[styles.gris, fort && styles.fort]}>{v.commandes}</Text>
      <Text style={[styles.chiffre, fort && styles.fort]}>{v.chiffre}</Text>
    </View>
  );
}

export function CarteVentes(props: {
  readonly l: LibellesArticle;
  readonly ventes: Charge<dashboard.TableauDeBord>;
  readonly surReessayer: () => void;
}) {
  const { l, ventes } = props;
  if (ventes.etat === 'chargement') return null;
  // Revue — un échec se dit, au lieu de faire disparaître le bloc.
  if (ventes.etat !== 'pret') {
    return (
      <Pressable onPress={props.surReessayer} accessibilityRole="button" style={styles.carte}>
        <Text style={styles.gris}>
          {estHorsLigne(ventes.erreur) ? l.horsLigne : l.ventesErreur}{' '}
          <Text style={styles.lien}>{l.reessayer}</Text>
        </Text>
      </Pressable>
    );
  }
  const v = lignesVentes(l, ventes.donnee);
  return (
    <View style={styles.carte}>
      <Text style={styles.section}>{l.mesVentes}</Text>
      <Text style={styles.titre}>{v.titre}</Text>
      {ventes.donnee.total.orders > 0 ? (
        <>
          {v.lignes.map((x) => (
            <Ligne key={x.libelle} v={x} />
          ))}
          <Ligne v={v.total} fort />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  carte: {
    gap: 6,
    padding: 12,
    marginBottom: 12,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  section: { fontSize: 13, fontWeight: '700', color: PALETTE.texteSecondaire },
  titre: { fontSize: 20, fontWeight: '700', color: PALETTE.texte },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 },
  texte: { flex: 1, fontSize: 15, color: PALETTE.texte },
  gris: { fontSize: 14, color: PALETTE.texteSecondaire },
  chiffre: { minWidth: 96, textAlign: 'right', fontSize: 15, color: PALETTE.texte },
  fort: { fontWeight: '700' },
  lien: { color: PALETTE.texte, textDecorationLine: 'underline' },
});
