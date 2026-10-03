/**
 * C · « Supprimer mon compte » — F0.11, design §3 C
 *
 * **Volontairement peu fluide** *(spec §5)* : un écran, une saisie, un bouton,
 * et l'alternative — désactiver — toujours visible.
 *
 * Trois choses que cet écran fait lui-même, parce qu'elles touchent le natif :
 *
 *   1. **Il suit l'état, il n'attend pas la réponse.** Dès que le compte passe
 *      en « suppression programmée » — 202 direct, 202 après la preuve
 *      d'identité, ou suppression déjà demandée depuis un autre appareil —
 *      l'écran se remplace par D. Un seul chemin pour trois cas.
 *   2. **Le retour Android est ignoré pendant l'envoi** : sinon la personne ne
 *      sait pas si c'est parti.
 *   3. **Les annonces au lecteur d'écran** : « mot correct » à la transition
 *      seulement, et sur un 409, l'annonce assertive puis le focus sur le titre
 *      des blocages.
 */
import { useEffect, useRef, useState } from 'react';
import type { ScrollView } from 'react-native';
import {
  AccessibilityInfo,
  BackHandler,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SPACING, TYPOGRAPHY } from '@jp/ui';
import { ariary, format } from '@jp/money';
import {
  ACCOUNT_LABELS,
  becameValid,
  blockerCards,
  canSubmitDeletion,
  confirmationPrompt,
  consequenceLines,
  failureText,
  fill,
  LABELS,
  noticeText,
  phaseOf,
  showMismatch,
  VERIFICATION_LABELS,
  type BlockerTarget,
} from '@jp/identite';

import { BoutonPrincipal } from '../../../composants/champs.js';
import { HAUTEUR_CONTROLE, PALETTE, RAYONS } from '../../../composants/theme.js';
import { PageVerification, Ressort } from '../../verification/composants/cadre.js';
import {
  Barre,
  BoutonDestructif,
  CarteBlocage,
  CarteConsequences,
  Lien,
  MessageSous,
} from '../composants/blocs.js';
import { PreuveSuppression } from '../composants/PreuveSuppression.js';
import { useContexteCompte } from '../contexte.js';

const formaterMontant = (n: number) => format(ariary(n));

export function EcranSuppression(props: {
  readonly surRetour: () => void;
  /** « Désactiver temporairement à la place » — REMPLACE C par B. */
  readonly surAlternative: () => void;
  /** Suppression programmée — REMPLACE C par D : le retour ne ramène jamais à la saisie. */
  readonly surProgrammee: () => void;
  /**
   * Ouvre la commande, la liste ou le studio. **Absent tant que ces écrans
   * n'existent pas** (EP03, EP05) : la carte s'affiche alors sans lien — un
   * lien qui ne mène nulle part est pire que son absence.
   */
  readonly surBlocage?: (cible: BlockerTarget) => void;
}) {
  const { compte, language } = useContexteCompte();
  const { state } = compte;
  const t = ACCOUNT_LABELS[language];
  const defilement = useRef<ScrollView>(null);
  const titreBlocages = useRef<Text>(null);
  const [focus, setFocus] = useState(false);

  // ── 1. Suivre l'état ──────────────────────────────────────────────────────
  const programmee = state.account !== null && phaseOf(state.account) === 'scheduled';
  const { surProgrammee } = props;
  useEffect(() => {
    if (programmee) surProgrammee();
  }, [programmee, surProgrammee]);

  // ── 2. Le retour Android pendant l'envoi ──────────────────────────────────
  const envoi = state.pending === 'delete';
  useEffect(() => {
    if (!envoi) return undefined;
    const abonnement = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => abonnement.remove();
  }, [envoi]);

  // ── 3. Les annonces ───────────────────────────────────────────────────────
  const precedente = useRef(state.confirmation);
  useEffect(() => {
    if (becameValid(precedente.current, state.confirmation)) {
      AccessibilityInfo.announceForAccessibility(t.accountConfirmReadyA11y);
    }
    precedente.current = state.confirmation;
  }, [state.confirmation, t.accountConfirmReadyA11y]);

  useEffect(() => {
    if (state.notice !== 'blocked-now') return;
    defilement.current?.scrollTo({ y: 0, animated: false });
    AccessibilityInfo.announceForAccessibilityWithOptions(t.accountErrorBlockedNow, {
      queue: false,
    });
    if (titreBlocages.current) {
      AccessibilityInfo.sendAccessibilityEvent(titreBlocages.current, 'focus');
    }
  }, [state.notice, t.accountErrorBlockedNow]);

  const cadre = (enfants: React.ReactNode) => (
    <PageVerification
      titre={t.accountDeleteTitle}
      horsLigne={state.offline}
      texteHorsLigne={LABELS[language].offline}
      surRetour={envoi ? () => undefined : props.surRetour}
      defilement={defilement}
    >
      <Text style={styles.intro}>{t.accountDeleteIntro}</Text>
      {enfants}
      <PreuveSuppression />
    </PageVerification>
  );

  // ── Chargement / erreur : ni champ, ni bouton ─────────────────────────────
  if (state.account === null) {
    if (state.loadFailed) {
      const tv = VERIFICATION_LABELS[language];
      return cadre(
        <>
          <Text style={styles.erreurTitre}>{t.accountErrorLoadTitle}</Text>
          <Text style={styles.secondaire}>{tv.errorBody}</Text>
          <Ressort />
          <BoutonPrincipal
            libelle={tv.errorButton}
            libelleAttente={LABELS[language].waiting}
            enCours={state.loading}
            actif={!state.loading}
            surAppui={() => void compte.reload()}
          />
        </>,
      );
    }
    return cadre(
      <View style={styles.squelette}>
        <Barre largeur="60%" hauteur={20} />
        <Barre largeur="100%" hauteur={16} />
        <Barre largeur="100%" hauteur={16} />
        <Barre largeur="80%" hauteur={16} />
      </View>,
    );
  }

  const a = state.account;
  const conseq = (
    <CarteConsequences
      titre={t.accountDeleteConsequencesTitle}
      lignes={consequenceLines(language, a.consequences, formaterMontant)}
    />
  );
  const alternative = (
    <View style={styles.alternative}>
      <Lien texte={t.accountDeleteAlternative} surAppui={props.surAlternative} centre />
    </View>
  );
  const annonce = state.notice ? noticeText(language, state.notice) : null;

  // ── Cas bloqué : blocages AU-DESSUS des conséquences (D-7), sans champ (D-6)
  if (a.blocages.length > 0) {
    return cadre(
      <>
        <Text ref={titreBlocages} style={styles.section} accessibilityRole="header">
          {t.accountDeleteBlockersTitle}
        </Text>
        {state.notice === 'blocked-now' && annonce ? (
          <Text style={styles.alerte} accessibilityLiveRegion="assertive">
            {annonce}
          </Text>
        ) : null}
        {blockerCards(language, a.blocages).map((c) => (
          <CarteBlocage
            key={c.code}
            titre={c.title}
            corps={c.body}
            {...(props.surBlocage
              ? { lien: c.action, surAppui: () => props.surBlocage?.(c.target) }
              : {})}
          />
        ))}
        {conseq}
        <Text style={[styles.secondaire, styles.pied]}>{t.accountDeleteBlockedFooter}</Text>
        <Ressort />
        {alternative}
      </>,
    );
  }

  // ── Cas nominal ───────────────────────────────────────────────────────────
  const mauvaisMot = showMismatch(state);
  const libelleChamp = confirmationPrompt(language);
  const erreur = failureText(language, state, 'delete');

  return cadre(
    <>
      {conseq}

      <Text style={styles.label}>{libelleChamp}</Text>
      <TextInput
        style={[styles.champ, focus && styles.champFocus, mauvaisMot && styles.champFautif]}
        value={state.confirmation}
        onChangeText={compte.setConfirmation}
        onFocus={() => setFocus(true)}
        onBlur={() => {
          setFocus(false);
          compte.blurConfirmation();
        }}
        editable={!envoi}
        accessibilityLabel={libelleChamp}
        accessibilityHint={t.accountConfirmHelp}
        // Les réglages du design §5, un par un : le clavier s'ouvre en
        // majuscules, rien ne corrige ni ne propose, et « Entrée » ferme le
        // clavier sans JAMAIS envoyer — la destruction passe par le bouton.
        autoCapitalize="characters"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        importantForAutofill="no"
        textContentType="none"
        // Seul moyen fiable de couper la barre de suggestions de Gboard ; le
        // texte reste visible (pas de `secureTextEntry`).
        keyboardType={Platform.OS === 'android' ? 'visible-password' : 'default'}
        returnKeyType="done"
        maxLength={24}
      />
      <Text style={[styles.aide, mauvaisMot && styles.aideFautive]}>
        {mauvaisMot
          ? fill(t.accountConfirmMismatch, { mot: t.accountConfirmWord })
          : t.accountConfirmHelp}
      </Text>

      <Ressort />
      <BoutonDestructif
        libelle={t.accountDeleteButton}
        libelleAttente={LABELS[language].waiting}
        indice={t.accountDeleteButtonHintDisabled}
        actif={canSubmitDeletion(state)}
        enCours={envoi}
        surAppui={() => void compte.requestDeletion()}
      />
      {erreur ? <MessageSous texte={erreur} /> : null}
      {state.notice === 'reverify-abandoned' && annonce ? <MessageSous texte={annonce} /> : null}
      {alternative}
    </>,
  );
}

const corps = { fontSize: TYPOGRAPHY.body.size, lineHeight: TYPOGRAPHY.body.lineHeight };

const styles = StyleSheet.create({
  intro: { ...corps, marginTop: SPACING.m, color: PALETTE.texte },
  section: { ...corps, marginTop: SPACING.l, fontWeight: '700', color: PALETTE.texte },
  alerte: { ...corps, marginTop: SPACING.s, color: PALETTE.danger },
  secondaire: { ...corps, color: PALETTE.texteSecondaire },
  pied: { marginTop: SPACING.m },
  erreurTitre: { marginTop: SPACING.l, fontSize: 18, fontWeight: '600', color: PALETTE.texte },
  squelette: { marginTop: SPACING.m, gap: SPACING.s },
  label: {
    marginTop: SPACING.l,
    marginBottom: SPACING.s,
    fontSize: TYPOGRAPHY.small.size,
    lineHeight: TYPOGRAPHY.small.lineHeight,
    color: PALETTE.texteSecondaire,
  },
  champ: {
    height: HAUTEUR_CONTROLE,
    paddingHorizontal: 18,
    borderRadius: RAYONS.champ,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    fontSize: 16,
    color: PALETTE.texte,
  },
  // Le focus et la faute se disent par une bordure de 2 : l'épaisseur change,
  // pas seulement la teinte *(R-Z1)*.
  champFocus: { borderWidth: 2, borderColor: PALETTE.texte },
  champFautif: { borderWidth: 2, borderColor: PALETTE.danger },
  aide: {
    marginTop: SPACING.s,
    fontSize: TYPOGRAPHY.small.size,
    lineHeight: TYPOGRAPHY.small.lineHeight,
    color: PALETTE.texteSecondaire,
  },
  aideFautive: { color: PALETTE.danger },
  // 16 sous le bouton, jamais 8 : un doigt qui vise le lien ne doit pas
  // toucher la destruction *(design §3 C, élément 9)*.
  alternative: { marginTop: SPACING.m },
});
