/**
 * Le flow d'authentification natif — F0.1
 *
 * **Un seul écran pour l'inscription ET la connexion.** Entrer une adresse
 * ouvre un compte existant ou en crée un ; il n'y a donc ni onglet, ni lien
 * « créer un compte » — le proposer obligerait la personne à savoir ce qu'elle
 * est avant d'avoir commencé, et ferait de l'écran un annuaire des inscrits
 * *(R-C9)*.
 *
 * Trois étapes, un seul écran, aucune route : l'historique de navigation n'a
 * rien à mémoriser ici, et un retour arrière au milieu d'un code à usage
 * unique ne mènerait nulle part.
 *
 * **La langue vient de l'appelant** depuis F0.8 : la route la lit dans le
 * fournisseur de langue (`noyau/LangueContexte.tsx`), et `onLanguage` fait
 * apparaître la bascule MG / FR de `PageAuth`, comme sur le web. Sans
 * `initialLanguage`, l'écran retombe sur l'appareil — en test, ou monté seul.
 * Basculer ne perd pas l'étape : l'état du parcours vit dans le hook, pas
 * dans les libellés.
 */
import { useMemo } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getLocales } from 'expo-localization';
import {
  screenLanguage,
  LABELS,
  withTime,
  type ScreenLanguage,
  initialScreenLanguage,
  remainingWait,
  showNoCodeHelp,
  RECOVERY_LABELS,
  waitLabel,
} from '@jp/identite';
import { reservationTimer } from '@jp/ui';
import type { Language } from '@jp/i18n';
import type { auth } from '@jp/contracts';

import { CasesCode } from '../../../composants/CasesCode.js';
import { EncartSecurite } from '../../../composants/bandeaux.js';
import { PageAuth, Ressort } from '../composants/chrome.js';
import {
  AideSansCode,
  Aide,
  BoutonPrincipal,
  CarteAttente,
  ChampTexte,
  LienRenvoi,
  MessageErreur,
  Soutien,
  Titre,
} from '../../../composants/champs.js';
import { IconeHorloge } from '../../../composants/icones.js';
import { PALETTE } from '../../../composants/theme.js';
import { LIBELLES_JURIDIQUE, MentionConditions } from '../../juridique/index.js';
import { useAuthOtp } from '../hooks/useAuthOtp.js';

export function EcranConnexion(props: {
  readonly base: string;
  readonly initialLanguage?: Language;
  /**
   * Pourquoi cet écran s'ouvre.
   *
   * Une union fermée, pas une chaîne libre : l'écran rend des motifs qu'il
   * CONNAÎT, donc dans la language courante. Un texte passé par l'appelant
   * arriverait dans la language de l'appelant — c'est-à-dire en français, quoi
   * qu'affiche le reste de l'écran.
   *
   * **Deux motifs, et un seul explique** *(F0.2, spéc fonctionnelle §5.2)* :
   *
   *   · `session-expiree` couvre l'expiration, le plafond des 180 jours, la
   *     coupure depuis un autre appareil et l'éviction par le plafond de cinq.
   *     On ne les distingue pas : la distinction n'apprendrait rien à qui vient
   *     de se faire couper volontairement, et renseignerait un attaquant.
   *   · `session-fermee` est la réutilisation de jeton détectée. C'est le SEUL
   *     cas où l'on dit pourquoi, parce qu'un retour muet à la connexion serait
   *     lu comme un bug — et c'est le seul endroit où l'on préfère inquiéter un
   *     peu plutôt que de laisser croire à une panne.
   */
  readonly motif?: 'session-expiree' | 'session-fermee';
  readonly onSession?: (session: auth.SessionResponse) => void;
  /** La bascule MG / FR (F0.8). Absente : pas de bascule. */
  readonly onLanguage?: (l: ScreenLanguage) => void;
  /**
   * F0.10 (RI-4) — le jeton invité à joindre à la vérification, lu au moment
   * de l'envoi. Absent : rien à reprendre.
   */
  readonly guestToken?: () => string | null;
  /** F0.10 (RI-6) — le code est vérifié : le jeton invité envoyé est consommé. */
  readonly onCodeVerified?: (session: auth.SessionResponse) => void;
  /**
   * F0.10 — le lien sous « Recevoir le code » : « Continuer sans compte » au
   * premier lancement, « Retour » quand l'écran vient de l'accueil invité
   * (design §2). Absent : pas de lien.
   */
  readonly lienInvite?: { readonly libelle: string; readonly surAppui: () => void };
  /**
   * F0.3 — « Je n'ai plus accès à cette adresse », et « Suivre ma demande »
   * quand un dossier est rangé sur l'appareil.
   */
  readonly recuperation?: {
    readonly surEntree: () => void;
    readonly surSuivi: (() => void) | null;
  };
  /** F13.7 (RC-1) — ouvrir les conditions et la confidentialité depuis la mention. */
  readonly conditions?: {
    readonly surCgu: () => void;
    readonly surConfidentialite: () => void;
  };
}) {
  /*
   * `getLocales()` est synchrone et rend les locales DANS L'ORDRE de
   * préférence de la personne. On ne garde que la première que l'on sait
   * rendre — le reste du travail est fait par `initialScreenLanguage`
   * (`@jp/identite`), la même décision que le fournisseur de langue : une seule
   * réponse à « quelle langue ? » dans toute l'application.
   */
  const language: ScreenLanguage = useMemo(
    () =>
      screenLanguage(
        // F0.8 — sans langue donnée, la même décision que le fournisseur
        // (malgache pour un appareil en anglais, RL-2), pas celle d'un en-tête.
        props.initialLanguage ??
          initialScreenLanguage(
            getLocales().map((l) => l.languageTag),
            null,
          ),
      ),
    [props.initialLanguage],
  );
  const flow = useAuthOtp({
    base: props.base,
    language,
    ...(props.onSession ? { onSession: props.onSession } : {}),
    ...(props.guestToken ? { guestToken: props.guestToken } : {}),
    ...(props.onCodeVerified ? { onCodeVerified: props.onCodeVerified } : {}),
  });
  const { state, dispatch } = flow;
  const t = LABELS[language];

  // Hors ligne masque l'error : la préséance est portée par le réducteur,
  // l'écran ne fait que la refléter.
  const error = state.offline ? null : state.failure;
  // F0.14 (RD-8) — un refus de débit ne s'affiche PAS comme une erreur : la
  // carte neutre prend sa place tant que le décompte court, puis plus rien.
  const attente = remainingWait(state, flow.now);
  const erreurAffichee = error?.code === 'OTP_DEBIT_DEPASSE' ? null : error;

  return (
    <PageAuth
      horsLigne={state.offline}
      texteHorsLigne={t.offline}
      {...(props.onLanguage ? { langue: language, surLangue: props.onLanguage } : {})}
    >
      {/*
       * Le clavier ne doit jamais recouvrir le champ en cours : sur iOS il se
       * pose PAR-DESSUS la vue, sur Android il redimensionne la fenêtre — d'où
       * les deux comportements distincts plutôt qu'un seul qui marcherait à
       * moitié des deux côtés.
       */}
      <KeyboardAvoidingView
        style={styles.plein}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.defilement}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {state.step === 'email' || state.step === 'done' ? (
            <>
              <Titre texte={t.screen1Title} />
              {/*
               * L'avis PREND LA PLACE du soutien, il ne s'y ajoute pas. Les
               * deux ne sont jamais utiles ensemble : « nous vous enverrons un
               * code » dit ce qui va se passer, « votre session a expiré » dit
               * pourquoi vous êtes là — et sous-entend la même suite.
               *
               * Quand il y a un motif, c'est un ENCART à hauteur fixe et non
               * une ligne de texte : gris neutre, bouclier gris-bleu, jamais
               * rouge. La personne n'a rien fait de mal, et l'inquiéter au
               * moment où on lui redemande son adresse est le plus sûr moyen
               * de la faire renoncer. La hauteur fixe, elle, garantit que les
               * quatre états de l'écran se succèdent sans qu'un pixel bouge.
               */}
              {props.motif ? (
                <EncartSecurite
                  texte={
                    props.motif === 'session-fermee' ? t.sessionClosedForSecurity : t.sessionExpired
                  }
                />
              ) : (
                <Soutien>{t.screen1Support}</Soutien>
              )}
              <ChampTexte
                label={t.screen1Label}
                exemple={t.screen1Example}
                valeur={state.email}
                enErreur={error !== null}
                surSaisie={(value) => dispatch({ type: 'setEmail', value })}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
                onSubmitEditing={flow.submit}
              />
              {attente !== null ? (
                <CarteAttente texte={withTime(t.rateLimited, waitLabel(attente))} />
              ) : erreurAffichee ? (
                <MessageErreur texte={erreurAffichee.message} />
              ) : null}
              <Aide texte={t.screen1Help} />
              <Ressort />
              <BoutonPrincipal
                libelle={t.screen1Button}
                libelleAttente={t.waiting}
                enCours={state.pending}
                actif={flow.canSubmit}
                surAppui={flow.submit}
              />
              {props.conditions ? (
                <MentionConditions
                  l={LIBELLES_JURIDIQUE[language]}
                  surCgu={props.conditions.surCgu}
                  surConfidentialite={props.conditions.surConfidentialite}
                />
              ) : null}
              {props.lienInvite ? (
                // Un LIEN, pas un second bouton (design §2) : deux boutons de
                // même poids diraient que les deux chemins se valent.
                <Pressable
                  onPress={props.lienInvite.surAppui}
                  accessibilityRole="link"
                  style={styles.lienInvite}
                >
                  <Text style={styles.lienInviteTexte}>{props.lienInvite.libelle}</Text>
                </Pressable>
              ) : null}
              {props.recuperation ? (
                <>
                  <Pressable
                    onPress={props.recuperation.surEntree}
                    accessibilityRole="link"
                    style={styles.lienRecuperation}
                  >
                    <Text style={styles.lienRecuperationTexte}>
                      {RECOVERY_LABELS[language].entry}
                    </Text>
                  </Pressable>
                  {props.recuperation.surSuivi ? (
                    <Pressable
                      onPress={props.recuperation.surSuivi}
                      accessibilityRole="link"
                      style={styles.lienRecuperation}
                    >
                      <Text style={styles.lienRecuperationTexte}>
                        {RECOVERY_LABELS[language].follow}
                      </Text>
                    </Pressable>
                  ) : null}
                </>
              ) : null}
            </>
          ) : null}

          {state.step === 'code' ? <EtapeCode flow={flow} language={language} /> : null}

          {state.step === 'firstName' ? (
            <>
              <Titre texte={t.screen3Title} />
              <ChampTexte
                label={t.screen3Label}
                exemple={t.screen3Example}
                valeur={state.firstName}
                enErreur={error !== null}
                surSaisie={(value) => dispatch({ type: 'setFirstName', value })}
                autoCapitalize="words"
                autoComplete="given-name"
                textContentType="givenName"
                onSubmitEditing={flow.submit}
              />
              {error ? <MessageErreur texte={error.message} /> : null}
              <Aide texte={t.screen3Help} />
              <Ressort />
              <BoutonPrincipal
                libelle={t.screen3Button}
                libelleAttente={t.waiting}
                enCours={state.pending}
                actif={flow.canSubmit}
                surAppui={flow.submit}
              />
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </PageAuth>
  );
}

/**
 * L'écran du code — le seul qui porte un minuteur.
 *
 * Le décompte se calcule depuis l'échéance rendue par le SERVEUR
 * (`reservationTimer`), jamais depuis une durée décidée ici : une horloge
 * locale dérive, et un minuteur qui ment sur un code encore valide fait
 * redemander un code pour rien.
 */
function EtapeCode({
  flow,
  language,
}: {
  readonly flow: ReturnType<typeof useAuthOtp>;
  readonly language: ScreenLanguage;
}) {
  const { state, dispatch } = flow;
  const t = LABELS[language];
  const error = state.offline ? null : state.failure;
  const attente = remainingWait(state, flow.now);
  const erreurAffichee = error?.code === 'OTP_DEBIT_DEPASSE' ? null : error;
  // « Renvoyer le code dans 0:24 » tant que le débit minute court (design §1).
  const renvoiDans =
    !flow.canResend && state.resendAllowedAt !== null && state.resendAllowedAt > flow.now
      ? waitLabel(state.resendAllowedAt - flow.now)
      : null;

  const timer = state.expiresAt
    ? reservationTimer(new Date(state.expiresAt), new Date(flow.now))
    : null;

  return (
    <>
      <Titre texte={t.screen2Title} />
      <Soutien>
        {t.screen2Sent} <Text style={styles.adresse}>{state.email}</Text>
        {' · '}
        <Text
          style={styles.modifier}
          onPress={() => dispatch({ type: 'changeEmail' })}
          accessibilityRole="button"
        >
          {t.edit}
        </Text>
      </Soutien>

      <CasesCode
        cases={state.boxes}
        label={t.screen2Label}
        enErreur={error !== null}
        surPose={(index, text) => dispatch({ type: 'setCodeBox', index, text })}
        surEffacement={(index) => dispatch({ type: 'clearCodeBox', index })}
      />

      {erreurAffichee ? <MessageErreur texte={erreurAffichee.message} /> : null}

      {/*
       * Une RANGÉE, pas une icône imbriquée dans le texte. React Native
       * accepte une vue dans un `Text`, mais l'aligne mal sur Android dès que
       * la taille de police du système change — et la maquette dessine bien
       * une rangée flex.
       */}
      {timer ? (
        <View style={styles.timer}>
          <IconeHorloge taille={15} couleur={timer.color} />
          <Text style={[styles.timerText, { color: timer.color }]}>
            {withTime(t.screen2Validity, timer.label)}
          </Text>
        </View>
      ) : null}

      {attente !== null ? (
        // Un 429 : la carte neutre prend la place du lien (design §1). Les
        // cases du code restent actives — le code déjà reçu vaut toujours.
        <CarteAttente texte={withTime(t.rateLimited, waitLabel(attente))} />
      ) : (
        <LienRenvoi
          texte={renvoiDans ? withTime(t.screen2ResendIn, renvoiDans) : t.screen2Resend}
          ouvert={flow.canResend}
          surAppui={flow.resend}
        />
      )}

      {showNoCodeHelp(state) ? (
        <AideSansCode
          titre={t.noCodeTitle}
          points={[t.noCodeSpam, t.noCodeTypo]}
          lien={t.useAnotherAddress}
          surLien={() => dispatch({ type: 'changeEmail' })}
        />
      ) : null}

      <Ressort />

      <BoutonPrincipal
        libelle={t.screen2Button}
        libelleAttente={t.waiting}
        enCours={state.pending}
        actif={flow.canSubmit}
        surAppui={flow.submit}
      />
    </>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  // `flexGrow` et non `flex` : le contenu doit pouvoir DÉPASSER quand le
  // clavier est ouvert, tout en remplissant l'écran quand il ne l'est pas.
  // C'est cette nuance qui permet au ressort de coller le bouton en bas sans
  // empêcher le défilement.
  defilement: { flexGrow: 1 },
  adresse: { fontWeight: '500', color: PALETTE.texte },
  modifier: { color: PALETTE.action, textDecorationLine: 'underline' },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 14 },
  timerText: { fontSize: 13, lineHeight: 17 },
  lienInvite: { minHeight: 48, marginTop: 24, alignItems: 'center', justifyContent: 'center' },
  lienInviteTexte: { fontSize: 16, color: PALETTE.action, textDecorationLine: 'underline' },
  lienRecuperation: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  lienRecuperationTexte: {
    fontSize: 14,
    color: PALETTE.texteSecondaire,
    textDecorationLine: 'underline',
  },
});
