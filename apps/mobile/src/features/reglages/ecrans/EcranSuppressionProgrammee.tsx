/**
 * D · « Suppression programmée » — F0.11, design §3 D
 *
 * Dire quand, et laisser revenir en arrière d'un geste.
 *
 * **Le nombre ET la date** (D-4) : « Dans 27 jours » dit l'urgence, la date —
 * venue du serveur — reste vraie quand l'horloge du téléphone dérive. Le nombre
 * est calculé par `daysLeft` *(pur, borné à [0, 30])*. Si la suppression a été
 * **reportée** par une commande en cours, le nombre disparaît : il mentirait.
 *
 * **Comme C, l'écran suit l'état** : dès que le compte n'est plus en
 * suppression — annulation réussie, déjà annulée ailleurs (404, puis
 * rechargement), ou arrivée sur D sans suppression — il rend la main à A.
 */
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, SPACING, TYPOGRAPHY } from '@jp/ui';
import {
  ACCOUNT_LABELS,
  countdownLabel,
  daysLeft,
  deletionDate,
  failureText,
  fill,
  LABELS,
  phaseOf,
  VERIFICATION_LABELS,
} from '@jp/identite';

import { BoutonPrincipal } from '../../../composants/champs.js';
import { PALETTE } from '../../../composants/theme.js';
import { PageVerification, Ressort } from '../../verification/composants/cadre.js';
import { Barre, CarteBlocage, MessageSous } from '../composants/blocs.js';
import { useContexteCompte } from '../contexte.js';

export function EcranSuppressionProgrammee(props: {
  readonly surRetour: () => void;
  /** Le compte n'est plus en suppression : retour à A. */
  readonly surPlusProgrammee: () => void;
  /** Injectable pour les tests ; l'horloge de l'appareil sinon. */
  readonly maintenant?: () => number;
}) {
  const { compte, language } = useContexteCompte();
  const { state } = compte;
  const t = ACCOUNT_LABELS[language];

  const plusProgrammee = state.account !== null && phaseOf(state.account) !== 'scheduled';
  const { surPlusProgrammee } = props;
  useEffect(() => {
    if (plusProgrammee) surPlusProgrammee();
  }, [plusProgrammee, surPlusProgrammee]);

  const cadre = (enfants: React.ReactNode) => (
    <PageVerification
      titre={t.accountScheduledTitle}
      horsLigne={state.offline}
      texteHorsLigne={LABELS[language].offline}
      surRetour={props.surRetour}
    >
      {enfants}
    </PageVerification>
  );

  const a = state.account;
  if (a === null && state.loadFailed) {
    // Arrivée par le bandeau, `GET` en échec : comme A, un message et « Réessayer ».
    const tv = VERIFICATION_LABELS[language];
    return cadre(
      <>
        <Text style={styles.erreurTitre}>{t.accountErrorLoadTitle}</Text>
        <Text style={styles.explication}>{tv.errorBody}</Text>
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
  if (a === null || a.suppressionPrevueLe === null) {
    // Chargement (ou transition vers A) : squelettes, bouton non monté.
    return cadre(
      <View style={styles.squelette}>
        <Barre largeur={160} hauteur={28} />
        <Barre largeur="100%" hauteur={16} />
      </View>,
    );
  }

  const jours = daysLeft(a.suppressionPrevueLe, (props.maintenant ?? Date.now)());
  const erreur = failureText(language, state, 'cancel');

  return cadre(
    <>
      {a.suppressionReportee ? null : (
        <Text style={styles.compte}>{countdownLabel(language, jours)}</Text>
      )}
      <Text style={styles.date}>
        {fill(t.accountScheduledDate, { date: deletionDate(language, a.suppressionPrevueLe) })}
      </Text>
      <Text style={styles.explication}>{t.accountScheduledBody}</Text>
      {a.suppressionReportee ? <CarteBlocage corps={t.accountScheduledPostponed} /> : null}

      <Ressort />
      <Text style={styles.aide}>{t.accountCancelHelp}</Text>
      <BoutonPrincipal
        libelle={t.accountCancelButton}
        libelleAttente={LABELS[language].waiting}
        enCours={state.pending === 'cancel'}
        actif={state.pending === null && !state.offline}
        surAppui={() => void compte.cancelDeletion()}
      />
      {erreur ? <MessageSous texte={erreur} /> : null}
    </>,
  );
}

const corps = { fontSize: TYPOGRAPHY.body.size, lineHeight: TYPOGRAPHY.body.lineHeight };

const styles = StyleSheet.create({
  squelette: { marginTop: SPACING.l, gap: SPACING.s },
  erreurTitre: { marginTop: SPACING.l, fontSize: 18, fontWeight: '600', color: PALETTE.texte },
  // 22 / 28 / 700 en `danger` : 6,47:1 sur blanc. Il passe à la ligne plutôt
  // que de rétrécir avec une grande taille de police système.
  compte: {
    marginTop: SPACING.l,
    fontSize: TYPOGRAPHY.heading.size,
    lineHeight: TYPOGRAPHY.heading.lineHeight,
    fontWeight: '700',
    color: COLORS.danger,
  },
  date: { ...corps, marginTop: SPACING.s, color: PALETTE.texte },
  explication: { ...corps, marginTop: SPACING.s, color: PALETTE.texteSecondaire },
  aide: {
    marginBottom: SPACING.s,
    textAlign: 'center',
    fontSize: TYPOGRAPHY.small.size,
    lineHeight: TYPOGRAPHY.small.lineHeight,
    color: PALETTE.texteSecondaire,
  },
});
