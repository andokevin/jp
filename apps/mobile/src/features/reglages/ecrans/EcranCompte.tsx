/**
 * A · « Mon compte » — F0.11, design §3 A
 *
 * Voir l'état de son compte, choisir entre les deux gestes. **Aucune règle
 * n'est écrite ici** : quelles lignes, quelle pastille, quel bouton viennent de
 * `homeViewOf` *(pur, testé dans `@jp/identite`)*. L'écran rend.
 *
 * Chargement : les lignes d'action ne sont **pas montées** — on ne propose pas
 * « Supprimer » à un compte peut-être déjà en suppression.
 */
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SPACING, TYPOGRAPHY } from '@jp/ui';
import {
  ACCOUNT_LABELS,
  deletionDate,
  fill,
  homeViewOf,
  LABELS,
  noticeText,
  failureText,
  VERIFICATION_LABELS,
  type AccountNotice,
  type AccountPhase,
} from '@jp/identite';

import { BoutonPrincipal } from '../../../composants/champs.js';
import { PALETTE } from '../../../composants/theme.js';
import { PageVerification, Ressort } from '../../verification/composants/cadre.js';
import { Barre, LigneReglage, MessageSous, PastilleEtat } from '../composants/blocs.js';
import { LIBELLES_JURIDIQUE } from '../../juridique/index.js';
import { useContexteCompte } from '../contexte.js';

export function EcranCompte(props: {
  readonly surRetour?: () => void;
  readonly surDesactiver: () => void;
  readonly surSupprimer: () => void;
  readonly surProgrammee: () => void;
  /** F13.7 — relire les conditions et la confidentialité. */
  readonly surJuridique?: (document: 'cgu' | 'confidentialite') => void;
}) {
  const { compte, language } = useContexteCompte();
  const { state } = compte;
  const t = ACCOUNT_LABELS[language];
  const tv = VERIFICATION_LABELS[language];

  // Les annonces (« compte réactivé », « suppression annulée ») sont rendues
  // une fois puis oubliées : sinon elles reviendraient à chaque visite de A.
  //
  // Seulement LES SIENNES : A reste monté sous C, et sa minuterie effacerait
  // sinon le « une commande vient de commencer » que C est en train de montrer.
  const sienne = state.notice !== null && ANNONCES_DE_A.has(state.notice);
  const annonce = sienne && state.notice ? noticeText(language, state.notice) : null;
  useEffect(() => {
    if (!sienne) return undefined;
    const minuterie = setTimeout(compte.readNotice, 6000);
    return () => clearTimeout(minuterie);
  }, [sienne, compte.readNotice]);

  const cadre = (enfants: React.ReactNode) => (
    <PageVerification
      titre={t.accountTitle}
      horsLigne={state.offline}
      texteHorsLigne={LABELS[language].offline}
      {...(props.surRetour ? { surRetour: props.surRetour } : {})}
    >
      {enfants}
    </PageVerification>
  );

  if (state.account === null) {
    if (state.loadFailed) {
      return cadre(
        <View style={styles.erreur}>
          <Text style={styles.erreurTitre}>{t.accountErrorLoadTitle}</Text>
          <Text style={styles.phrase}>{tv.errorBody}</Text>
          <Ressort />
          <BoutonPrincipal
            libelle={tv.errorButton}
            libelleAttente={LABELS[language].waiting}
            enCours={state.loading}
            actif={!state.loading}
            surAppui={() => void compte.reload()}
          />
        </View>,
      );
    }
    return cadre(
      <View style={styles.squelette}>
        <Barre largeur={96} hauteur={24} />
        <Barre largeur="100%" hauteur={16} />
      </View>,
    );
  }

  const a = state.account;
  const vue = homeViewOf(a);
  const echeance = a.suppressionPrevueLe ? deletionDate(language, a.suppressionPrevueLe) : '';
  const erreurReactivation = failureText(language, state, 'reactivate');

  return cadre(
    <>
      <PastilleEtat
        surtitre={t.accountStatusLabel}
        libelle={libelleEtat(t, vue.phase)}
        ton={vue.tone}
      />
      <Text style={styles.phrase}>{phraseEtat(t, vue.phase, echeance, a.statut)}</Text>

      {annonce ? <MessageSous texte={annonce} discret /> : null}

      <View style={styles.separateur} />
      {vue.showScheduledRow ? (
        <LigneReglage
          titre={t.accountScheduledTitle}
          aide={echeance}
          surAppui={props.surProgrammee}
        />
      ) : null}
      {vue.showDeactivate ? (
        <LigneReglage
          titre={t.accountDeactivateRow}
          aide={t.accountDeactivateRowHelp}
          surAppui={props.surDesactiver}
        />
      ) : null}
      {vue.showDelete ? (
        <LigneReglage
          titre={t.accountDeleteRow}
          aide={t.accountDeleteRowHelp}
          danger
          surAppui={props.surSupprimer}
        />
      ) : null}
      {props.surJuridique ? (
        <>
          <LigneReglage
            titre={LIBELLES_JURIDIQUE[language].ligneConfidentialite}
            aide={LIBELLES_JURIDIQUE[language].ligneConfidentialiteAide}
            surAppui={() => props.surJuridique?.('confidentialite')}
          />
          <LigneReglage
            titre={LIBELLES_JURIDIQUE[language].ligneCgu}
            aide={LIBELLES_JURIDIQUE[language].ligneCguAide}
            surAppui={() => props.surJuridique?.('cgu')}
          />
        </>
      ) : null}

      <Ressort />
      {vue.showReactivate ? (
        <>
          <BoutonPrincipal
            libelle={t.accountReactivateButton}
            libelleAttente={LABELS[language].waiting}
            enCours={state.pending === 'reactivate'}
            actif={state.pending === null && !state.offline}
            surAppui={() => void compte.reactivate()}
          />
          {erreurReactivation ? <MessageSous texte={erreurReactivation} /> : null}
        </>
      ) : null}
    </>,
  );
}

const ANNONCES_DE_A: ReadonlySet<AccountNotice> = new Set([
  'reactivated',
  'cancelled',
  'nothing-to-cancel',
]);

type T = (typeof ACCOUNT_LABELS)['fr'];

function libelleEtat(t: T, phase: AccountPhase): string {
  switch (phase) {
    case 'active':
      return t.accountStatusActive;
    case 'deactivated':
      return t.accountStatusDeactivated;
    case 'scheduled':
      return t.accountStatusDeletionScheduled;
    case 'suspended':
      return t.accountStatusSuspended;
  }
}

function phraseEtat(t: T, phase: AccountPhase, echeance: string, statut: string): string {
  switch (phase) {
    case 'active':
      return t.accountStatusActiveHelp;
    case 'deactivated':
      return t.accountStatusDeactivatedHelp;
    case 'scheduled':
      // Suspendu ET programmé : la date d'abord, la sanction reste dite par le bandeau.
      return (
        fill(t.accountScheduledDate, { date: echeance }) +
        (statut === 'suspended' ? ` ${t.accountBannerSuspended}.` : '')
      );
    case 'suspended':
      return t.accountBannerSuspended;
  }
}

const styles = StyleSheet.create({
  phrase: {
    marginTop: SPACING.s,
    fontSize: TYPOGRAPHY.body.size,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    color: PALETTE.texteSecondaire,
  },
  separateur: { marginTop: SPACING.l, height: 1, backgroundColor: PALETTE.bordure },
  squelette: { marginTop: SPACING.l, gap: SPACING.s },
  erreur: { flex: 1, marginTop: SPACING.l },
  erreurTitre: { fontSize: 18, fontWeight: '600', color: PALETTE.texte },
});
