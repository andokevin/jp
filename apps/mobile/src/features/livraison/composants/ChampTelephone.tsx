/**
 * F0.16 — le numéro du destinataire, vérifié en ligne (design §1)
 *
 * Le champ, le lien « Vérifier » à droite, puis, une fois le code parti, six
 * cases et un décompte ; à 60 s, « Continuer sans vérifier ».
 *
 * **Ce composant ne rend aucun état « bloquant »** (R-C16) : l'écran parent
 * (la commande, F3.3) n'a rien pour désactiver un paiement avec lui.
 */
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { COLORS, SPACING, TYPOGRAPHY } from '@jp/ui';
import {
  LABELS,
  PHONE_LABELS,
  fill,
  waitLabel,
  withTime,
  type ScreenLanguage,
  type UsePhoneVerification,
} from '@jp/identite';

import { CasesCode } from '../../../composants/CasesCode.js';
import { CarteAttente, MessageErreur } from '../../../composants/champs.js';
import { HAUTEUR_CONTROLE, PALETTE, RAYONS } from '../../../composants/theme.js';

export function ChampTelephone(props: {
  readonly langue: ScreenLanguage;
  readonly verification: UsePhoneVerification;
}) {
  const t = PHONE_LABELS[props.langue];
  const v = props.verification;
  const { state, now, dispatch } = v;
  const attente =
    state.rateLimitedUntil !== null && state.rateLimitedUntil > now
      ? state.rateLimitedUntil - now
      : null;
  const erreur = state.failure?.code === 'DEBIT_DEPASSE' ? null : state.failure;

  return (
    <View>
      <Text style={styles.label}>{t.label}</Text>
      <View style={[styles.boite, erreur !== null && styles.boiteFautive]}>
        <TextInput
          style={styles.saisie}
          value={state.input}
          onChangeText={(value) => dispatch({ type: 'set-input', value })}
          placeholder={t.example}
          placeholderTextColor={PALETTE.texteSecondaire}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          accessibilityLabel={t.labelA11y}
          // Assez pour coller « +261 34 12 345 67 » (revue).
          maxLength={20}
        />
        {state.step !== 'verified' && state.step !== 'code-sent' ? (
          <Pressable
            onPress={() => void v.send()}
            disabled={!v.canSend}
            accessibilityRole="button"
            accessibilityState={{ disabled: !v.canSend, busy: state.pending }}
            hitSlop={8}
            style={styles.cible}
          >
            <Text style={[styles.lien, !v.canSend && styles.lienEteint]}>
              {state.pending ? t.waiting : t.verify}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {state.step === 'verified' ? (
        <Text style={styles.etat} accessibilityLiveRegion="polite">
          <Text accessibilityElementsHidden importantForAccessibility="no">
            ✓{' '}
          </Text>
          {t.verified}
        </Text>
      ) : null}
      {state.step === 'skipped' ? (
        <Text style={styles.discret} accessibilityLiveRegion="polite">
          {t.unverified}
        </Text>
      ) : null}

      {state.step === 'code-sent' ? (
        <View style={styles.bloc}>
          <Text style={styles.discret}>{fill(t.sentTo, { phone: state.input })}</Text>
          <CasesCode
            cases={state.boxes}
            label={t.codeLabel}
            enErreur={erreur !== null}
            surPose={(index, text) => {
              dispatch({ type: 'set-box', index, text });
            }}
            surEffacement={(index) => dispatch({ type: 'clear-box', index })}
          />
          <View style={styles.ligne}>
            <Pressable
              onPress={() => void v.verify()}
              disabled={!v.canVerify}
              accessibilityRole="button"
              accessibilityState={{ disabled: !v.canVerify }}
              hitSlop={8}
              style={styles.cible}
            >
              <Text style={[styles.lien, !v.canVerify && styles.lienEteint]}>{t.confirm}</Text>
            </Pressable>
            {v.countdownS !== null ? (
              <Text style={styles.discret}>{waitLabel(v.countdownS * 1000)}</Text>
            ) : (
              <Pressable
                onPress={() => void v.send()}
                disabled={!v.canSend}
                accessibilityRole="button"
                accessibilityState={{ disabled: !v.canSend, busy: state.pending }}
                hitSlop={8}
                style={styles.cible}
              >
                <Text style={[styles.lien, !v.canSend && styles.lienEteint]}>{t.resend}</Text>
              </Pressable>
            )}
          </View>
        </View>
      ) : null}

      {attente !== null ? (
        <CarteAttente texte={withTime(LABELS[props.langue].rateLimited, waitLabel(attente))} />
      ) : erreur?.code === 'SMS_INDISPONIBLE' ? (
        <Text style={styles.discret} accessibilityLiveRegion="polite">
          {t.smsUnavailable}
        </Text>
      ) : erreur && erreur.message !== '' ? (
        <MessageErreur texte={erreur.message} />
      ) : null}

      {v.canSkip ? (
        // RT-3 — un lien secondaire : continuer ne demande aucune confirmation.
        <Pressable
          onPress={v.skip}
          accessibilityRole="button"
          accessibilityLiveRegion="polite"
          style={[styles.continuer, styles.cible]}
          hitSlop={8}
        >
          <Text style={styles.continuerTexte}>{t.skip}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    marginTop: SPACING.l,
    marginBottom: SPACING.s,
    fontSize: 13,
    letterSpacing: 13 * 0.08,
    color: PALETTE.texteSecondaire,
  },
  boite: {
    height: HAUTEUR_CONTROLE,
    paddingHorizontal: 18,
    borderRadius: RAYONS.champ,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.s,
  },
  boiteFautive: { borderColor: PALETTE.danger },
  saisie: { flex: 1, fontSize: 17, letterSpacing: 0.5, color: PALETTE.texte },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
  lienEteint: { color: PALETTE.texteSecondaire },
  etat: { marginTop: SPACING.s, fontSize: TYPOGRAPHY.body.size, color: COLORS.text },
  discret: {
    marginTop: SPACING.s,
    fontSize: TYPOGRAPHY.small.size,
    lineHeight: TYPOGRAPHY.small.lineHeight,
    color: COLORS.textSecondary,
  },
  bloc: { marginTop: SPACING.s },
  ligne: {
    marginTop: SPACING.s,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  continuer: { marginTop: SPACING.m },
  // Revue — 44 dp de cible, même pour un lien texte.
  cible: { minHeight: 44, justifyContent: 'center' },
  continuerTexte: {
    fontSize: 15,
    color: COLORS.textSecondary,
    textDecorationLine: 'underline',
  },
});
