/**
 * « Économie de données » — F0.9, design §2
 *
 * Une ligne à bascule, puis la liste de CE QUI CHANGE — toujours la même,
 * seul son intitulé dit l'état en mots (« Ce qui change maintenant » /
 * « … une fois activé ») : une liste qui apparaîtrait à l'activation ferait
 * sauter l'écran sous le doigt. Pas de bouton : la bascule est sa propre
 * confirmation, et le mode vaut sur l'appareil sans attendre le réseau (RE-2).
 *
 * Sans état : tout vient du fournisseur, passé par la route.
 */
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, SPACING, TYPOGRAPHY } from '@jp/ui';
import {
  DATA_SAVER_LABELS,
  LABELS,
  LANGUAGE_LABELS,
  type LanguageSync,
  type ScreenLanguage,
} from '@jp/identite';

import { PageVerification } from '../../verification/composants/cadre.js';
import { LigneBascule, Lien, Point } from '../composants/blocs.js';

export function EcranEconomie(props: {
  readonly langue: ScreenLanguage;
  readonly actif: boolean;
  readonly sync: LanguageSync;
  readonly connecte: boolean;
  readonly horsLigne: boolean;
  readonly surBascule: (actif: boolean) => void;
  readonly surReessayer: () => void;
  readonly surRetour: () => void;
}) {
  const t = DATA_SAVER_LABELS[props.langue];
  const tl = LANGUAGE_LABELS[props.langue];
  return (
    <PageVerification
      titre={t.dataSaverTitle}
      horsLigne={props.horsLigne}
      texteHorsLigne={LABELS[props.langue].offline}
      surRetour={props.surRetour}
    >
      <View style={styles.bascule}>
        <LigneBascule
          titre={t.dataSaverTitle}
          aide={t.dataSaverHelp}
          active={props.actif}
          surAppui={() => props.surBascule(!props.actif)}
        />
      </View>

      <Text style={styles.intitule} accessibilityRole="header">
        {props.actif ? t.dataSaverChangesOn : t.dataSaverChangesOff}
      </Text>
      <Point>{t.dataSaverChangeImages}</Point>
      <Point>{t.dataSaverChangeQuality}</Point>
      <Point>{t.dataSaverChangeAutoplay}</Point>
      <Point>{t.dataSaverChangePreload}</Point>

      {props.connecte && props.sync === 'pending' ? (
        <Text style={[styles.etat, styles.discret]}>{tl.languagePendingOffline}</Text>
      ) : null}
      {props.connecte && props.sync === 'failed' ? (
        // Pas en rouge : ce téléphone économise déjà ; seul le compte attend.
        <View style={styles.etat}>
          <Text style={styles.texte}>{tl.languageErrorSendFailed}</Text>
          <Lien texte={tl.languageRetry} surAppui={props.surReessayer} />
        </View>
      ) : null}

      <Text style={[styles.note, styles.discret]}>
        {props.connecte ? t.dataSaverNote : tl.languageNoteGuest}
      </Text>
    </PageVerification>
  );
}

const petit = { fontSize: TYPOGRAPHY.small.size, lineHeight: TYPOGRAPHY.small.lineHeight };

const styles = StyleSheet.create({
  bascule: { marginTop: SPACING.l },
  intitule: {
    marginTop: SPACING.l,
    fontSize: TYPOGRAPHY.body.size,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    fontWeight: '700',
    color: COLORS.text,
  },
  etat: { ...petit, marginTop: SPACING.m },
  texte: { ...petit, color: COLORS.text },
  discret: { color: COLORS.textSecondary },
  note: { ...petit, marginTop: SPACING.m },
});
