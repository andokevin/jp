/**
 * F0.10 — l'accueil de l'invité (design §3)
 *
 * Le CADRE qui recevra le fil de la tranche 1, bandeau à sa place définitive.
 * Aucune requête (RI-2) : il ne connaît ni chargement, ni erreur, ni hors
 * ligne (design §7). « Mon compte » et « Mon profil » n'y sont pas — il n'y a
 * pas de compte ; « Langue » et « Économie de données » y sont, parce qu'ils
 * valent sur l'appareil sans compte (F0.8 RL-3, F0.9 RE-2).
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  DATA_SAVER_LABELS,
  GUEST_LABELS,
  LANGUAGE_LABELS,
  type ScreenLanguage,
} from '@jp/identite';

import { PALETTE } from '../../../composants/theme.js';
import { BandeauInvite } from '../composants/BandeauInvite.js';

export function AccueilInvite(props: {
  readonly langue: ScreenLanguage;
  readonly surCreerCompte: () => void;
  readonly surLangue: () => void;
  readonly surEconomie: () => void;
}) {
  const t = GUEST_LABELS[props.langue];
  return (
    <View style={styles.page}>
      <SafeAreaView edges={['top']} style={styles.contenu}>
        <Text style={styles.titre} accessibilityRole="header">
          {t.guestHomeTitle}
        </Text>
        <Text style={styles.texte}>{t.guestHomeText}</Text>
        <Lien libelle={LANGUAGE_LABELS[props.langue].languageEntry} surAppui={props.surLangue} />
        <Lien
          libelle={DATA_SAVER_LABELS[props.langue].dataSaverTitle}
          surAppui={props.surEconomie}
        />
      </SafeAreaView>
      <BandeauInvite langue={props.langue} surCreerCompte={props.surCreerCompte} />
    </View>
  );
}

function Lien(props: { readonly libelle: string; readonly surAppui: () => void }) {
  return (
    <Pressable onPress={props.surAppui} accessibilityRole="link" style={styles.lien}>
      <Text style={styles.lienTexte}>{props.libelle}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PALETTE.fond },
  contenu: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 8,
  },
  titre: { fontSize: 22, fontWeight: '700', color: PALETTE.texte, textAlign: 'center' },
  texte: { fontSize: 16, lineHeight: 24, textAlign: 'center', color: PALETTE.texteSecondaire },
  lien: { minHeight: 48, justifyContent: 'center' },
  lienTexte: { fontSize: 16, color: PALETTE.action, textDecorationLine: 'underline' },
});
