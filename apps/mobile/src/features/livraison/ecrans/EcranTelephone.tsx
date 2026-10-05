/**
 * F0.16 — l'écran provisoire « Mon téléphone » (design §2). Il accueille
 * `ChampTelephone` jusqu'à ce que la commande (F3.3) le porte.
 */
import { StyleSheet, Text } from 'react-native';
import { COLORS, SPACING, TYPOGRAPHY } from '@jp/ui';
import { LABELS, PHONE_LABELS, type ScreenLanguage, type UsePhoneVerification } from '@jp/identite';

import { PageVerification } from '../../verification/composants/cadre.js';
import { ChampTelephone } from '../composants/ChampTelephone.js';

export function EcranTelephone(props: {
  readonly langue: ScreenLanguage;
  readonly verification: UsePhoneVerification;
  readonly surRetour: () => void;
}) {
  const t = PHONE_LABELS[props.langue];
  return (
    <PageVerification
      titre={t.title}
      horsLigne={false}
      texteHorsLigne={LABELS[props.langue].offline}
      surRetour={props.surRetour}
    >
      <Text style={styles.intro}>{t.intro}</Text>
      <ChampTelephone langue={props.langue} verification={props.verification} />
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  intro: {
    fontSize: TYPOGRAPHY.body.size,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    color: COLORS.textSecondary,
    marginBottom: SPACING.s,
  },
});
