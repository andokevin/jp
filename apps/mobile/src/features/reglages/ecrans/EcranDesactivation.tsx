/**
 * B · « Désactiver mon compte » — F0.11, design §3 B
 *
 * Une pause, confirmée en un geste. **Pas de preuve d'identité, pas de saisie**
 * *(spec §1)* : c'est le geste qu'on veut rendre facile, pour qu'il soit choisi
 * à la place de la suppression. Bouton framboise (D-13) : réversible, donc
 * jamais peint en rouge.
 */
import { useCallback } from 'react';
import { StyleSheet, Text } from 'react-native';
import { SPACING, TYPOGRAPHY } from '@jp/ui';
import { ACCOUNT_LABELS, failureText, LABELS } from '@jp/identite';

import { BoutonPrincipal } from '../../../composants/champs.js';
import { PALETTE } from '../../../composants/theme.js';
import { PageVerification, Ressort } from '../../verification/composants/cadre.js';
import { MessageSous, Point } from '../composants/blocs.js';
import { useContexteCompte } from '../contexte.js';

export function EcranDesactivation(props: {
  readonly surRetour: () => void;
  /** Après le 200 : retour à A, qui montre l'état désactivé. */
  readonly surTermine: () => void;
}) {
  const { compte, language } = useContexteCompte();
  const { state } = compte;
  const t = ACCOUNT_LABELS[language];
  const erreur = failureText(language, state, 'deactivate');

  const desactiver = useCallback(async () => {
    // Idempotent côté serveur : un compte déjà désactivé ailleurs rend son
    // état, sans erreur — on revient à A dans les deux cas.
    if (await compte.deactivate()) props.surTermine();
  }, [compte, props]);

  return (
    <PageVerification
      titre={t.accountDeactivateTitle}
      horsLigne={state.offline}
      texteHorsLigne={LABELS[language].offline}
      surRetour={props.surRetour}
    >
      <Text style={styles.intro}>{t.accountDeactivateIntro}</Text>
      <Point>{t.accountDeactivatePointHidden}</Point>
      <Point>{t.accountDeactivatePointKept}</Point>
      <Point>{t.accountDeactivatePointReturn}</Point>
      <Ressort />
      <BoutonPrincipal
        libelle={t.accountDeactivateButton}
        libelleAttente={LABELS[language].waiting}
        enCours={state.pending === 'deactivate'}
        actif={state.pending === null && !state.offline}
        surAppui={() => void desactiver()}
      />
      {erreur ? <MessageSous texte={erreur} /> : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  intro: {
    marginTop: SPACING.m,
    fontSize: TYPOGRAPHY.body.size,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    color: PALETTE.texte,
  },
});
