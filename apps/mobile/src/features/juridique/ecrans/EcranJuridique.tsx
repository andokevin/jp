/**
 * F13.7 — un texte juridique, lu dans l'application : les conditions
 * d'utilisation ou la confidentialité. Le texte vient du contrat (`legal`),
 * la même source que la version enregistrée et que les durées purgées.
 */
import { StyleSheet, Text, View } from 'react-native';
import { legal } from '@jp/contracts';

import { PALETTE } from '../../../composants/theme.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import type { LibellesJuridique } from '../libelles.js';

export function EcranJuridique(props: {
  readonly document: legal.LegalDocumentKey;
  readonly l: LibellesJuridique;
  readonly surRetour: () => void;
}) {
  const d = legal.DOCUMENTS[props.document];
  return (
    // Le texte est dans l’application : il se lit hors ligne.
    <PageVerification
      titre={d.titre}
      horsLigne={false}
      texteHorsLigne=""
      surRetour={props.surRetour}
    >
      {props.l.enFrancais ? <Text style={styles.note}>{props.l.enFrancais}</Text> : null}
      {d.sections.map((s) => (
        <View key={s.titre} style={styles.section}>
          <Text style={styles.titre} accessibilityRole="header">
            {s.titre}
          </Text>
          {s.paragraphes.map((p) => (
            <Text key={p} style={styles.paragraphe}>
              {p}
            </Text>
          ))}
        </View>
      ))}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: 14, color: PALETTE.texteSecondaire, marginBottom: 12 },
  section: { gap: 8, marginBottom: 20 },
  titre: { fontSize: 17, fontWeight: '700', color: PALETTE.texte },
  paragraphe: { fontSize: 15, lineHeight: 22, color: PALETTE.texte },
});
