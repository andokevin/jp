/**
 * F0.15 — « Changer mon email » (design §1 à §3)
 *
 * Un écran, trois pas, une frise. Le pas vient du réducteur (`@jp/identite`),
 * qui le déduit de la demande ouverte sur le serveur : rouvrir l'écran reprend
 * au bon pas (RE-4). « Je n'ai plus accès à cette adresse » est là à chaque
 * pas (RE-8).
 */
import { StyleSheet, Text, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { COLORS, SPACING, TYPOGRAPHY } from '@jp/ui';
import {
  EMAIL_CHANGE_LABELS,
  fill,
  frieze,
  isSameAddress,
  waitLabel,
  withTime,
  LABELS,
  type ScreenLanguage,
  type UseEmailChange,
} from '@jp/identite';

import { PageVerification } from '../../verification/composants/cadre.js';
import { Lien } from '../composants/blocs.js';
import { CasesCode } from '../../../composants/CasesCode.js';
import {
  BoutonPrincipal,
  CarteAttente,
  ChampTexte,
  MessageErreur,
} from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';

export function EcranChangementEmail(props: {
  readonly langue: ScreenLanguage;
  readonly changement: UseEmailChange;
  readonly surRetour: () => void;
  readonly surRecuperation: () => void;
  readonly surFin: () => void;
}) {
  const t = EMAIL_CHANGE_LABELS[props.langue];
  const { state, now, dispatch } = props.changement;
  const pas = frieze(state.step);
  const attente =
    state.rateLimitedUntil !== null && state.rateLimitedUntil > now
      ? state.rateLimitedUntil - now
      : null;
  const renvoiDans =
    state.resendAllowedAt !== null && state.resendAllowedAt > now
      ? waitLabel(state.resendAllowedAt - now)
      : null;
  const erreur = state.failure?.code === 'DEBIT_DEPASSE' ? null : state.failure;

  const bouton = (libelle: string) => (
    <BoutonPrincipal
      libelle={libelle}
      libelleAttente={t.waiting}
      enCours={state.pending}
      actif={props.changement.canSubmit}
      surAppui={props.changement.submit}
    />
  );

  return (
    <PageVerification
      titre={t.title}
      horsLigne={false}
      texteHorsLigne={LABELS[props.langue].offline}
      surRetour={props.surRetour}
    >
      {pas !== null ? <Frise pas={pas} langue={props.langue} /> : null}

      {state.step === 'loading' ? <Text style={styles.texte}>{t.loading}</Text> : null}
      {state.step === 'load-failed' ? (
        <View>
          <MessageErreur texte={t.loadFailed} />
          <Lien texte={t.retry} role="button" surAppui={() => void props.changement.reload()} />
        </View>
      ) : null}

      {state.step === 'start' ? (
        <>
          <CarteBouclier texte={t.warning} />
          {/*
           * L'adresse actuelle se LIT, elle ne se saisit pas : un champ
           * désactivé ressemblerait à un champ cassé, et `ChampTexte` refuse
           * `editable` à dessein (liste blanche de `composants/champs.tsx`).
           */}
          <View accessible accessibilityLabel={`${t.currentLabel} ${state.currentEmail ?? ''}`}>
            <Text style={styles.etiquette}>{t.currentLabel}</Text>
            <Text style={styles.actuelle}>{state.currentEmail ?? ''}</Text>
          </View>
          <Text style={styles.texte}>{t.willSend}</Text>
        </>
      ) : null}

      {state.step === 'old-code' || state.step === 'new-code' ? (
        <>
          <Text style={styles.texte}>
            {fill(t.sentTo, {
              email: (state.step === 'old-code' ? state.currentEmail : state.newEmail) ?? '',
            })}
            {state.step === 'new-code' ? (
              <Text
                style={styles.modifier}
                accessibilityRole="button"
                onPress={() => dispatch({ type: 'edit-new' })}
              >
                {' · '}
                {t.edit}
              </Text>
            ) : null}
          </Text>
          <CasesCode
            cases={state.boxes}
            label={t.codeLabel}
            enErreur={erreur !== null}
            surPose={(index, text) => dispatch({ type: 'set-box', index, text })}
            surEffacement={(index) => dispatch({ type: 'clear-box', index })}
          />
        </>
      ) : null}

      {state.step === 'new' ? (
        <>
          <ChampTexte
            label={t.newLabel}
            exemple={t.newExample}
            valeur={state.newEmail}
            enErreur={erreur !== null || isSameAddress(state)}
            surSaisie={(value) => dispatch({ type: 'set-new', value })}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            onSubmitEditing={props.changement.submit}
          />
          {isSameAddress(state) ? <MessageErreur texte={t.sameAddress} /> : null}
        </>
      ) : null}

      {state.step === 'done' ? (
        <>
          <Text style={styles.titreFait} accessibilityRole="header">
            {t.doneTitle}
          </Text>
          <Text style={styles.texte} accessibilityLiveRegion="polite">
            {fill(t.done, { email: state.currentEmail ?? '' })}
          </Text>
        </>
      ) : null}

      {attente !== null ? (
        <CarteAttente texte={withTime(LABELS[props.langue].rateLimited, waitLabel(attente))} />
      ) : erreur && erreur.message !== '' ? (
        <MessageErreur texte={erreur.message} />
      ) : null}

      <View style={styles.pied}>
        {state.step === 'start' ? bouton(t.sendCode) : null}
        {state.step === 'old-code' ? bouton(t.verify) : null}
        {state.step === 'new' ? bouton(t.getCode) : null}
        {state.step === 'new-code' ? bouton(t.confirm) : null}
        {state.step === 'done' ? (
          <BoutonPrincipal
            libelle={t.finish}
            libelleAttente={t.waiting}
            enCours={false}
            actif
            surAppui={props.surFin}
          />
        ) : null}

        {state.step === 'old-code' || state.step === 'new-code' ? (
          <Lien
            texte={renvoiDans ? fill(t.resendIn, { time: renvoiDans }) : t.noCode}
            role="button"
            surAppui={props.changement.resend}
          />
        ) : null}
        {pas !== null ? <Lien texte={t.noAccess} surAppui={props.surRecuperation} /> : null}
      </View>
    </PageVerification>
  );
}

/** Design §2 — trois points reliés ; lue d'un trait au lecteur d'écran. */
function Frise({ pas, langue }: { readonly pas: 1 | 2 | 3; readonly langue: ScreenLanguage }) {
  const t = EMAIL_CHANGE_LABELS[langue];
  const noms = [t.stepVerify, t.stepNew, t.stepConfirm] as const;
  return (
    <View
      accessible
      accessibilityLabel={fill(t.stepOf, { n: String(pas), name: noms[pas - 1] ?? '' })}
      style={styles.frise}
    >
      {noms.map((nom, i) => {
        const n = i + 1;
        const fait = n < pas;
        const enCours = n === pas;
        return (
          <View key={nom} style={styles.etape} importantForAccessibility="no-hide-descendants">
            <View style={[styles.point, enCours && styles.pointEnCours, fait && styles.pointFait]}>
              {fait ? <Text style={styles.coche}>✓</Text> : null}
            </View>
            <Text style={[styles.nomEtape, enCours && styles.nomEnCours]}>{nom}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** La carte neutre du pas 1 (design §2) : une explication, pas une alerte. */
function CarteBouclier({ texte }: { readonly texte: string }) {
  return (
    <View style={styles.carte}>
      <Svg width={22} height={22} viewBox="0 0 24 24">
        <Path
          d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6l8-3z"
          stroke={PALETTE.texteSecondaire}
          strokeWidth={2.75}
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
      <Text style={styles.carteTexte}>{texte}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  etiquette: { fontSize: TYPOGRAPHY.small.size, color: COLORS.textSecondary, marginTop: SPACING.m },
  actuelle: { fontSize: TYPOGRAPHY.body.size, color: COLORS.text, fontWeight: '600', marginTop: 2 },
  texte: {
    fontSize: TYPOGRAPHY.body.size,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    color: COLORS.textSecondary,
    marginTop: SPACING.m,
  },
  modifier: { color: PALETTE.action, fontWeight: '600' },
  titreFait: { fontSize: 22, fontWeight: '600', color: COLORS.text, marginTop: SPACING.l },
  pied: { marginTop: SPACING.l, gap: SPACING.s },
  frise: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.m,
  },
  etape: { flex: 1, alignItems: 'center', gap: SPACING.xs },
  point: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: PALETTE.bordure,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointEnCours: { backgroundColor: PALETTE.action, borderColor: PALETTE.action },
  pointFait: { backgroundColor: PALETTE.texteSecondaire, borderColor: PALETTE.texteSecondaire },
  coche: { color: PALETTE.texteInverse, fontSize: 12, fontWeight: '700' },
  nomEtape: { fontSize: TYPOGRAPHY.small.size, color: COLORS.textSecondary, textAlign: 'center' },
  nomEnCours: { color: COLORS.text, fontWeight: '600' },
  carte: {
    flexDirection: 'row',
    gap: SPACING.s,
    padding: SPACING.m,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
    marginBottom: SPACING.m,
  },
  carteTexte: {
    flex: 1,
    fontSize: TYPOGRAPHY.small.size,
    lineHeight: TYPOGRAPHY.small.lineHeight,
    color: COLORS.text,
  },
});
