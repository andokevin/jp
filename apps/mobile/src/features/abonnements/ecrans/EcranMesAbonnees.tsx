/**
 * V2-3 (F7.15, R-Q3) — « Mes abonnées », côté boutique : le compteur, les
 * nouvelles des 30 derniers jours, puis la liste — un prénom et une date,
 * jamais une adresse ni un numéro.
 */
import { StyleSheet, Text, View } from 'react-native';

import { PageVerification } from '../../verification/composants/cadre.js';
import {
  BoutonSecondaire,
  EtatChargement,
  EtatErreur,
  EtatVide,
} from '../../../composants/etats.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { EtatAbonnees } from '../hooks/useMesAbonnees.js';
import type { LibellesAbonnements } from '../libelles.js';
import { depuis } from '../vue.js';

export function EcranMesAbonnees(props: {
  readonly l: LibellesAbonnements;
  readonly etat: EtatAbonnees;
  readonly surRecharger: () => void;
  readonly surSuite: () => void;
  readonly surRetour: () => void;
}) {
  const { l, etat: e } = props;
  return (
    <PageVerification
      titre={l.mesAbonnees}
      horsLigne={e.etat === 'horsLigne'}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {e.etat === 'chargement' ? <EtatChargement texte={l.chargement} /> : null}
      {e.etat === 'erreur' || e.etat === 'horsLigne' ? (
        <EtatErreur
          texte={e.etat === 'erreur' ? l.erreur : l.horsLigne}
          horsLigne={e.etat === 'horsLigne'}
          reessayer={l.reessayer}
          surReessayer={props.surRecharger}
        />
      ) : null}
      {e.etat === 'pret' ? (
        <>
          <View style={styles.carte} accessible>
            <Text style={styles.grand}>{l.abonnees(e.donnees.count)}</Text>
            <Text style={[styles.gris, e.donnees.new30d > 0 && styles.hausse]}>
              {l.progression.replace('{n}', String(e.donnees.new30d))}
            </Text>
          </View>
          <Text style={styles.petit}>{l.confidentialite}</Text>
          {e.donnees.elements.length === 0 ? <EtatVide titre={l.aucuneAbonnee} /> : null}
          {e.donnees.elements.map((a, i) => (
            <View key={`${a.since}-${i}`} style={styles.ligne}>
              <Text style={styles.nom}>{a.firstName ?? l.anonyme}</Text>
              <Text style={styles.gris}>{depuis(l, a.since)}</Text>
            </View>
          ))}
          {e.donnees.curseurSuivant ? (
            <View style={styles.suite}>
              <BoutonSecondaire libelle={l.voirPlus} surAppui={props.surSuite} />
            </View>
          ) : null}
        </>
      ) : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  carte: {
    padding: ESPACE.m,
    gap: 4,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  grand: { fontSize: 26, fontWeight: '700', color: PALETTE.texte },
  hausse: { color: PALETTE.succes, fontWeight: '700' },
  ligne: {
    minHeight: 56,
    justifyContent: 'center',
    gap: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.bordure,
  },
  nom: { fontSize: 16, fontWeight: '600', color: PALETTE.texte },
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  petit: { fontSize: 13, color: PALETTE.texteSecondaire, marginVertical: ESPACE.s },
  suite: { marginTop: ESPACE.m },
});
