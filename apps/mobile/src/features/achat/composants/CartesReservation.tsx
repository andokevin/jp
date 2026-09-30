/** F1.10 — la carte de file et la carte « expirée » (design §1, §2). */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BoutonPrincipal } from '../../identite/composants/champs.js';
import { PALETTE, RAYONS } from '../../identite/theme.js';
import { texteFile, type LibellesAchat } from '../libelles.js';

export function CarteFile(props: {
  readonly l: LibellesAchat;
  readonly position: number;
  readonly surQuitter: () => void;
}) {
  return (
    <View style={styles.carte} accessibilityLiveRegion="polite">
      <Text style={styles.texte}>{texteFile(props.l, props.position)}</Text>
      <Pressable onPress={props.surQuitter} accessibilityRole="button" style={styles.lien}>
        <Text style={styles.lienTexte}>{props.l.quitterFile}</Text>
      </Pressable>
    </View>
  );
}

export function CarteExpiree(props: {
  readonly l: LibellesAchat;
  readonly article: string;
  readonly enCours: boolean;
  readonly surReprendre: () => void;
}) {
  return (
    <View style={styles.carte} accessibilityLiveRegion="polite">
      <Text style={styles.titre}>{props.l.expireTitre}</Text>
      <Text style={styles.texte}>{props.l.expireCorps.replace('{article}', props.article)}</Text>
      <BoutonPrincipal
        libelle={props.l.reprendre}
        libelleAttente={props.l.reprendre}
        enCours={props.enCours}
        actif={!props.enCours}
        surAppui={props.surReprendre}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  carte: { gap: 8, padding: 16, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  titre: { fontSize: 17, fontWeight: '700', color: PALETTE.texte },
  texte: { fontSize: 15, lineHeight: 21, color: PALETTE.texte },
  lien: { minHeight: 48, justifyContent: 'center' },
  lienTexte: { fontSize: 15, color: PALETTE.texte, textDecorationLine: 'underline' },
});
