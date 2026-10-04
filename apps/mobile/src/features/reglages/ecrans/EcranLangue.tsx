/**
 * « Langue » — F0.8, design §2
 *
 * Deux lignes, Malagasy toujours en premier, chaque nom écrit dans SA langue.
 * **Pas de bouton « Enregistrer »** : l'écran entier change sous les yeux, c'est
 * lui la confirmation, et l'application ne doit pas dépendre du réseau pour
 * changer de langue (RL-6). L'envoi au compte part derrière.
 *
 * L'écran ne tient aucun état : langue, choix et envoi viennent du
 * fournisseur de langue, passés par la route. Il n'y a donc ni chargement ni
 * vide — la langue est connue avant le premier écran.
 */
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, SPACING, TYPOGRAPHY } from '@jp/ui';
import {
  LABELS,
  LANGUAGE_LABELS,
  SCREEN_LANGUAGES,
  type LanguageSync,
  type ScreenLanguage,
} from '@jp/identite';

import { PageVerification } from '../../verification/composants/cadre.js';
import { LignesRadio } from '../../profil/composants/choix.js';
import { Lien } from '../composants/blocs.js';

export function EcranLangue(props: {
  readonly langue: ScreenLanguage;
  readonly sync: LanguageSync;
  readonly connecte: boolean;
  readonly horsLigne: boolean;
  readonly surChoix: (l: ScreenLanguage) => void;
  readonly surReessayer: () => void;
  readonly surRetour: () => void;
}) {
  const t = LANGUAGE_LABELS[props.langue];
  return (
    <PageVerification
      titre={t.languageTitle}
      horsLigne={props.horsLigne}
      texteHorsLigne={LABELS[props.langue].offline}
      surRetour={props.surRetour}
    >
      <View style={styles.groupe}>
        <LignesRadio
          groupe={t.languageGroupA11y}
          lignes={SCREEN_LANGUAGES.map((l) => ({
            cle: l,
            libelle: t.languageNameOf[l],
            coche: props.langue === l,
            langue: l,
          }))}
          surAppui={props.surChoix}
        />
      </View>

      {props.connecte && props.sync === 'pending' ? (
        <Text style={[styles.etat, styles.discret]}>{t.languagePendingOffline}</Text>
      ) : null}
      {props.connecte && props.sync === 'failed' ? (
        // Pas en rouge : la moitié qui compte a réussi — la langue a changé.
        <View style={styles.etat}>
          <Text style={styles.texte}>{t.languageErrorSendFailed}</Text>
          <Lien texte={t.languageRetry} surAppui={props.surReessayer} />
        </View>
      ) : null}

      <Text style={[styles.note, styles.discret]}>
        {props.connecte ? t.languageNote : t.languageNoteGuest}
      </Text>
    </PageVerification>
  );
}

const petit = { fontSize: TYPOGRAPHY.small.size, lineHeight: TYPOGRAPHY.small.lineHeight };

const styles = StyleSheet.create({
  groupe: { marginTop: SPACING.l },
  etat: { ...petit, marginTop: SPACING.m },
  texte: { ...petit, color: COLORS.text },
  discret: { color: COLORS.textSecondary },
  note: { ...petit, marginTop: SPACING.m },
});
