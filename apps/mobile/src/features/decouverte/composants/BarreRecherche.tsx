/**
 * V2-1 — la barre de recherche de l'accueil : le champ, les recherches
 * récentes (F8.8), et deux puces — « Filtres (n) » et le tri — qui ouvrent la
 * même feuille.
 *
 * Les recherches récentes ne s'affichent que le champ vide et actif : elles
 * proposent sans encombrer.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ESPACE, HAUTEUR_CONTROLE, PALETTE, RAYONS } from '../../../composants/index.js';
import type { LibellesDecouverte } from '../libelles.js';
import { nombreFiltres, type Filtres } from '../vue.js';

export function BarreRecherche(props: {
  readonly l: LibellesDecouverte;
  readonly saisie: string;
  readonly filtres: Filtres;
  readonly recentes: readonly string[];
  readonly surSaisie: (t: string) => void;
  readonly surValider: (t: string) => void;
  readonly surOublierRecentes: () => void;
  readonly surOuvrirFiltres: () => void;
}) {
  const { l } = props;
  const [actif, setActif] = useState(false);
  const n = nombreFiltres(props.filtres);
  const montrerRecentes = actif && props.saisie === '' && props.recentes.length > 0;

  return (
    <View style={styles.colonne}>
      <View style={styles.champ}>
        <TextInput
          value={props.saisie}
          onChangeText={props.surSaisie}
          onSubmitEditing={() => props.surValider(props.saisie)}
          onFocus={() => setActif(true)}
          onBlur={() => setActif(false)}
          placeholder={l.rechercher}
          placeholderTextColor={PALETTE.texteSecondaire}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel={l.rechercher}
          style={styles.saisie}
        />
        {props.saisie ? (
          <Pressable
            onPress={() => props.surSaisie('')}
            accessibilityRole="button"
            accessibilityLabel={l.effacerTexte}
            hitSlop={8}
            style={styles.croix}
          >
            <Text style={styles.croixTexte}>×</Text>
          </Pressable>
        ) : null}
      </View>

      {montrerRecentes ? (
        <View style={styles.recentes}>
          <View style={styles.recentesEntete}>
            <Text style={styles.petit}>{l.recentes}</Text>
            <Pressable onPress={props.surOublierRecentes} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.lien}>{l.oublierRecentes}</Text>
            </Pressable>
          </View>
          {props.recentes.map((r) => (
            <Pressable
              key={r}
              onPress={() => props.surValider(r)}
              accessibilityRole="button"
              style={styles.recente}
            >
              <Text style={styles.recenteTexte}>{r}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          onPress={props.surOuvrirFiltres}
          accessibilityRole="button"
          style={[styles.puce, n > 0 && styles.puceActive]}
        >
          <Text style={[styles.puceTexte, n > 0 && styles.puceTexteActive]}>
            {n > 0 ? `✓ ${l.filtresN.replace('{n}', String(n))}` : l.filtres}
          </Text>
        </Pressable>
        <Pressable
          onPress={props.surOuvrirFiltres}
          accessibilityRole="button"
          accessibilityLabel={`${l.trier} : ${l.tris[props.filtres.tri]}`}
          style={styles.puce}
        >
          <Text style={styles.puceTexte}>
            {l.trier} : {l.tris[props.filtres.tri]}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: ESPACE.s },
  champ: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: HAUTEUR_CONTROLE,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYONS.pilule,
    borderWidth: 1.5,
    borderColor: PALETTE.bordure,
    backgroundColor: PALETTE.fond,
  },
  saisie: { flex: 1, fontSize: 16, color: PALETTE.texte, paddingVertical: ESPACE.s },
  croix: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  croixTexte: { fontSize: 22, color: PALETTE.texteSecondaire },
  recentes: {
    padding: ESPACE.s,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  recentesEntete: { flexDirection: 'row', justifyContent: 'space-between', padding: ESPACE.xs },
  recente: { minHeight: 44, justifyContent: 'center', paddingHorizontal: ESPACE.s },
  recenteTexte: { fontSize: 15, color: PALETTE.texte },
  petit: { fontSize: 13, color: PALETTE.texteSecondaire },
  lien: { fontSize: 13, fontWeight: '600', color: PALETTE.action },
  actions: { flexDirection: 'row', gap: ESPACE.s, flexWrap: 'wrap' },
  puce: {
    minHeight: 40,
    paddingHorizontal: ESPACE.m,
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1.5,
    borderColor: PALETTE.bordure,
  },
  puceActive: { borderColor: PALETTE.action, backgroundColor: PALETTE.action },
  puceTexte: { fontSize: 14, color: PALETTE.texte },
  puceTexteActive: { color: PALETTE.texteInverse, fontWeight: '700' },
});
