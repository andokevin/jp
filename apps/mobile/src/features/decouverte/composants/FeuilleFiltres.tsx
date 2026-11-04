/**
 * V2-1 — la feuille « Filtres » : taille, budget, état, tri. Un brouillon local,
 * appliqué d'un coup par « Voir les résultats » : chaque puce touchée ne
 * relance pas une recherche (heuristique 7, et le forfait).
 *
 * Les tailles proposées sont celles que le serveur a trouvées en vente ; une
 * puce choisie porte une coche (R-Z1), pas seulement une couleur.
 */
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { article, discovery } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

import { BoutonTexte } from '../../../composants/boutons.js';
import { BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { FeuilleModale } from '../../../composants/dialogue.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/index.js';
import { LIBELLES_VITRINE } from '../../vitrine/index.js';
import type { LibellesDecouverte } from '../libelles.js';
import { basculer, lirePrix, type Filtres } from '../vue.js';

export function FeuilleFiltres(props: {
  readonly l: LibellesDecouverte;
  readonly langue: ScreenLanguage;
  readonly filtres: Filtres;
  /** Les tailles en vente (`Discovery.sizes`). */
  readonly tailles: readonly string[];
  readonly surFermeture: () => void;
  readonly surAppliquer: (f: Omit<Filtres, 'texte'>) => void;
}) {
  const { l } = props;
  const [tailles, setTailles] = useState(props.filtres.tailles);
  const [etats, setEtats] = useState(props.filtres.etats);
  const [tri, setTri] = useState(props.filtres.tri);
  const [min, setMin] = useState(props.filtres.prixMin?.toString() ?? '');
  const [max, setMax] = useState(props.filtres.prixMax?.toString() ?? '');

  const prixMin = lirePrix(min);
  const prixMax = lirePrix(max);
  const inverse = prixMin !== null && prixMax !== null && prixMin > prixMax;
  const conditions = LIBELLES_VITRINE[props.langue].conditions;

  const appliquer = () => {
    if (inverse) return;
    props.surAppliquer({ tailles, etats, tri, prixMin, prixMax });
    props.surFermeture();
  };

  return (
    <FeuilleModale visible surFermeture={props.surFermeture}>
      <ScrollView contentContainerStyle={styles.colonne} keyboardShouldPersistTaps="handled">
        <Text style={styles.titre} accessibilityRole="header">
          {l.filtres}
        </Text>

        {props.tailles.length > 0 ? (
          <Section titre={l.tailles}>
            {props.tailles.map((t) => (
              <Puce
                key={t}
                libelle={t}
                choisie={tailles.includes(t)}
                surAppui={() => setTailles((x) => basculer(x, t))}
              />
            ))}
          </Section>
        ) : null}

        <Text style={styles.sousTitre}>{l.budget}</Text>
        <View style={styles.rangee}>
          <View style={styles.flexible}>
            <ChampTexte
              label={l.prixMin}
              valeur={min}
              exemple="0"
              enErreur={inverse}
              surSaisie={setMin}
              keyboardType="number-pad"
            />
          </View>
          <View style={styles.flexible}>
            <ChampTexte
              label={l.prixMax}
              valeur={max}
              exemple="100000"
              enErreur={inverse}
              surSaisie={setMax}
              keyboardType="number-pad"
            />
          </View>
        </View>
        {inverse ? <MessageErreur texte={l.prixInverse} /> : null}

        <Section titre={l.etat}>
          {article.CLOTHING_CONDITIONS.map((c) => (
            <Puce
              key={c}
              libelle={conditions[c]}
              choisie={etats.includes(c)}
              surAppui={() => setEtats((x) => basculer(x, c))}
            />
          ))}
        </Section>

        <Section titre={l.trier}>
          {discovery.DISCOVERY_SORTS.map((t) => (
            <Puce key={t} libelle={l.tris[t]} choisie={tri === t} surAppui={() => setTri(t)} />
          ))}
        </Section>

        <BoutonPrincipal
          libelle={l.voirResultats}
          libelleAttente={l.voirResultats}
          enCours={false}
          actif={!inverse}
          surAppui={appliquer}
        />
        <BoutonTexte
          texte={l.toutEffacer}
          surAppui={() => {
            setTailles([]);
            setEtats([]);
            setTri('recent');
            setMin('');
            setMax('');
          }}
        />
      </ScrollView>
    </FeuilleModale>
  );
}

function Section(props: { readonly titre: string; readonly children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sousTitre}>{props.titre}</Text>
      <View style={styles.puces}>{props.children}</View>
    </View>
  );
}

function Puce(props: {
  readonly libelle: string;
  readonly choisie: boolean;
  readonly surAppui: () => void;
}) {
  return (
    <Pressable
      onPress={props.surAppui}
      accessibilityRole="button"
      accessibilityState={{ selected: props.choisie }}
      hitSlop={4}
      style={[styles.puce, props.choisie && styles.puceChoisie]}
    >
      <Text style={[styles.puceTexte, props.choisie && styles.puceTexteChoisie]}>
        {props.choisie ? `✓ ${props.libelle}` : props.libelle}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: ESPACE.m, paddingBottom: ESPACE.m },
  titre: { fontSize: 20, fontWeight: '700', color: PALETTE.texte },
  sousTitre: { fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  section: { gap: ESPACE.s },
  rangee: { flexDirection: 'row', gap: ESPACE.s },
  flexible: { flex: 1 },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.s },
  puce: {
    minHeight: 40,
    paddingHorizontal: ESPACE.m,
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1.5,
    borderColor: PALETTE.bordure,
  },
  puceChoisie: { borderColor: PALETTE.action, backgroundColor: PALETTE.action },
  puceTexte: { fontSize: 14, color: PALETTE.texte },
  puceTexteChoisie: { color: PALETTE.texteInverse, fontWeight: '700' },
});
