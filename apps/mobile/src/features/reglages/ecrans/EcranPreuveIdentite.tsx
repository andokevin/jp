/**
 * « Confirmez que c'est bien vous » — F0.2, R-C17 / décision D10
 *
 * **Cet écran sert bien au-delà de F0.2**, et il est écrit pour ça : le
 * paiement, le retrait et le changement d'adresse le rebrancheront tel quel.
 * Il ne sait donc rien des appareils — il prouve une identité, ouvre dix
 * minutes de confiance, et rend la main.
 *
 * Deux chemins, et le second n'est pas le cas dégradé : un compte ouvert par
 * code ou par Google n'a jamais choisi de mot de passe *(F0.1)*. La phrase qui
 * explique POURQUOI on redemande est obligatoire — sans elle, l'écran est lu
 * comme un bug, et quelqu'un qui croit à un bug ferme l'application.
 */
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LABELS, maskEmail, withTime, type ScreenLanguage } from '@jp/identite';
import type { Reverify } from '@jp/identite';
import { reservationTimer } from '@jp/ui';

import { CasesCode } from '../../../composants/CasesCode.js';
import { BoutonTexte } from '../../../composants/boutons.js';
import { Aide, BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { IconeBouclier, IconeHorloge, IconeOeil } from '../../../composants/icones.js';
import { BandeauCache } from '../../../composants/bandeaux.js';
import { ESPACE, PALETTE, RAYONS, SERIF } from '../../../composants/theme.js';

export function EcranPreuveIdentite({
  flow,
  language,
  email,
  surAnnulation,
  explication,
  texteHorsLigne,
}: {
  readonly flow: Reverify;
  readonly language: ScreenLanguage;
  readonly email: string;
  readonly surAnnulation: () => void;
  /**
   * POURQUOI on redemande — propre à chaque appelant *(D10)*. Par défaut, la
   * phrase des appareils ; la suppression de compte (F0.11) passe la sienne.
   */
  readonly explication?: string;
  /** Ce qu'on ne peut pas faire hors ligne. Même défaut, même raison. */
  readonly texteHorsLigne?: string;
}) {
  const t = LABELS[language];
  const { state, dispatch } = flow;
  // Hors ligne masque l'erreur : la préséance est portée par le réducteur,
  // l'écran ne fait que la refléter.
  const erreur = state.offline ? null : state.failure;
  const [visible, setVisible] = useState(false);

  const minuteur =
    state.expiresAt !== null
      ? reservationTimer(new Date(state.expiresAt), new Date(flow.now))
      : null;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {state.offline ? <BandeauCache texte={t.offline} /> : null}

      <View style={styles.pastille}>
        <IconeBouclier taille={22} couleur={PALETTE.identite} />
      </View>

      <Text style={styles.titre} accessibilityRole="header">
        {t.reverifyTitle}
      </Text>

      {/*
       * La phrase qui explique. Elle annonce les deux choses qu'on a le droit
       * de savoir avant de taper un secret : que le geste est définitif, et
       * qu'on ne le redemandera pas dans la foulée.
       */}
      <Text style={styles.explication}>{explication ?? t.reverifyExplain}</Text>

      {state.step === 'password' ? (
        <>
          <View style={styles.champ}>
            <ChampTexte
              label={t.reverifyPasswordLabel}
              exemple=""
              valeur={state.password}
              enErreur={erreur !== null}
              surSaisie={(value) => dispatch({ type: 'setPassword', value })}
              secureTextEntry={!visible}
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              onSubmitEditing={() => void flow.submit()}
            />
            {/*
             * L'œil est POSÉ SUR le champ, pas à côté : sur 360 dp, une
             * colonne de plus rognerait la saisie de vingt caractères.
             */}
            <Pressable
              style={styles.oeil}
              onPress={() => setVisible((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={visible ? t.hidePassword : t.showPassword}
              accessibilityState={{ selected: visible }}
              hitSlop={ESPACE.s}
            >
              <IconeOeil taille={19} couleur={PALETTE.texteSecondaire} barre={!visible} />
            </Pressable>
          </View>

          {erreur ? <MessageErreur texte={erreur.message} /> : null}

          {/* Toujours offert, même à un compte qui A un mot de passe : on en
              oublie un, et l'impasse serait sans issue. */}
          <Pressable onPress={flow.useCode} accessibilityRole="button" style={styles.lien}>
            <Text style={styles.texteLien}>{t.reverifyUseCode}</Text>
          </Pressable>
        </>
      ) : (
        <>
          <View style={styles.envoi}>
            <Text style={styles.envoiTexte}>
              {state.expiresAt === null ? t.reverifyCodeWillBeSent : t.reverifyCodeSentTo}{' '}
              <Text style={styles.adresse}>{maskEmail(email)}</Text>
            </Text>
          </View>

          {state.expiresAt !== null ? (
            <>
              <CasesCode
                cases={state.boxes}
                label={t.screen2Label}
                enErreur={erreur !== null}
                surPose={(index, text) => dispatch({ type: 'setCodeBox', index, text })}
                surEffacement={(index) => dispatch({ type: 'clearCodeBox', index })}
              />

              {erreur ? <MessageErreur texte={erreur.message} /> : null}

              <View style={styles.ligneMinuteur}>
                {minuteur ? (
                  <View style={styles.minuteur}>
                    <IconeHorloge taille={14} couleur={minuteur.color} />
                    <Text style={[styles.minuteurTexte, { color: minuteur.color }]}>
                      {withTime(t.screen2Validity, minuteur.label)}
                    </Text>
                  </View>
                ) : (
                  <View />
                )}
                <Pressable
                  onPress={flow.resend}
                  disabled={!flow.canResend}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !flow.canResend }}
                  hitSlop={ESPACE.s}
                >
                  <Text style={[styles.renvoi, flow.canResend && styles.renvoiOuvert]}>
                    {t.screen2Resend}
                  </Text>
                </Pressable>
              </View>
            </>
          ) : (
            erreur && <MessageErreur texte={erreur.message} />
          )}
        </>
      )}

      {state.offline ? <Aide texte={texteHorsLigne ?? t.reverifyOffline} /> : null}

      <View style={styles.actions}>
        <BoutonTexte texte={t.cancel} surAppui={surAnnulation} />
        {/*
         * Un compte sans mot de passe qui n'a pas encore demandé son code voit
         * « Recevoir le code » : le bouton principal porte l'étape suivante,
         * il ne confirme pas quelque chose qui n'a pas été saisi.
         */}
        <View style={styles.principal}>
          {state.step === 'code' && state.expiresAt === null ? (
            <BoutonPrincipal
              libelle={t.reverifySend}
              libelleAttente={t.waiting}
              enCours={state.pending}
              actif={!state.pending && !state.offline}
              surAppui={flow.useCode}
            />
          ) : (
            <BoutonPrincipal
              libelle={t.reverifyConfirm}
              libelleAttente={t.waiting}
              enCours={state.pending}
              actif={flow.canSubmit}
              surAppui={() => void flow.submit()}
            />
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  pastille: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    backgroundColor: PALETTE.fondIdentite,
    marginBottom: ESPACE.s + 4,
  },
  titre: {
    fontFamily: SERIF,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '600',
    color: PALETTE.texte,
  },
  explication: {
    marginTop: ESPACE.s,
    fontSize: 13.5,
    lineHeight: 19,
    color: PALETTE.texteSecondaire,
  },

  champ: { justifyContent: 'center' },
  oeil: { position: 'absolute', right: ESPACE.m, bottom: 18 },

  lien: { minHeight: 44, justifyContent: 'center' },
  texteLien: {
    fontSize: 14,
    fontWeight: '500',
    color: PALETTE.texte,
    textDecorationLine: 'underline',
  },

  envoi: {
    marginTop: ESPACE.m,
    padding: ESPACE.m - 2,
    borderRadius: RAYONS.champ - 4,
    backgroundColor: PALETTE.fondBandeau,
  },
  envoiTexte: { fontSize: 13.5, lineHeight: 19, color: PALETTE.texte },
  adresse: { fontWeight: '700' },

  ligneMinuteur: {
    marginTop: ESPACE.s + 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  minuteur: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  minuteurTexte: { fontSize: 12.5 },
  renvoi: { fontSize: 13, fontWeight: '500', color: PALETTE.texteSecondaire },
  renvoiOuvert: { color: PALETTE.action, textDecorationLine: 'underline' },

  actions: { marginTop: ESPACE.m },
  principal: { marginTop: ESPACE.xs },
});
