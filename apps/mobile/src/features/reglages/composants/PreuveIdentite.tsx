/**
 * La preuve d'identité, en modale — F0.2 RG-12, montée par F0.11
 *
 * **Elle n'apparaît qu'au moment d'envoyer** *(D-5)* : sur un 403
 * `REVERIFICATION_REQUISE`, le réducteur passe `proofRequested` à vrai et cette
 * modale s'ouvre par-dessus C. Au succès, le hook rejoue la suppression avec la
 * saisie intacte ; à l'abandon, C revient tel quel avec un message.
 *
 * **Deux moyens, jamais les deux à la fois** *(contrat `reverifySchema`)* : le
 * mot de passe, ou un code reçu par courriel — un compte ouvert par code n'a
 * jamais choisi de mot de passe.
 *
 * Le frontend F0.2 n'étant pas livré, cet écran est le premier à exister ; ses
 * mots sont les `reverify*` d'`ACCOUNT_LABELS`, à déplacer avec lui.
 */
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SPACING } from '@jp/ui';
import { ACCOUNT_LABELS, fill, LABELS, type AccountFailure } from '@jp/identite';

import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { HAUTEUR_CONTROLE, PALETTE, RAYONS, SERIF } from '../../../composants/theme.js';
import { useContexteCompte } from '../contexte.js';
import { Lien } from './blocs.js';

type Moyen = 'mot-de-passe' | 'code';

export function PreuveIdentite() {
  const { compte, language, email } = useContexteCompte();
  const t = ACCOUNT_LABELS[language];
  const [moyen, setMoyen] = useState<Moyen>('mot-de-passe');
  const [valeur, setValeur] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);

  const ouvert = compte.state.proofRequested;

  // Après un rejeu réussi, C est remplacé par D et cette modale disparaît
  // pendant que `confirmer` attend encore : aucune écriture d'état après coup.
  const vivant = useRef(true);
  useEffect(() => {
    vivant.current = true;
    return () => {
      vivant.current = false;
    };
  }, []);

  const dire = (f: AccountFailure | null) =>
    setRefus(
      f === null
        ? null
        : f.kind === 'offline'
          ? t.accountErrorOfflineAction
          : f.kind === 'other' && f.message !== ''
            ? f.message
            : t.accountErrorSendFailed,
    );

  const fermer = () => {
    // Pas de fermeture pendant l'envoi : la preuve partie, la personne ne
    // saurait plus si elle a dit oui ou non. Le hook, lui, ne rejoue pas une
    // preuve dont la modale a été refermée.
    if (enCours) return;
    setValeur('');
    setRefus(null);
    setMoyen('mot-de-passe');
    compte.abandonProof();
  };

  const confirmer = async () => {
    setEnCours(true);
    const f = await compte.prove(moyen === 'code' ? { code: valeur } : { motDePasse: valeur });
    if (!vivant.current) return;
    setEnCours(false);
    dire(f);
    // La modale se ferme d'elle-même au succès (`proofRequested` repasse à
    // faux) : on n'efface la saisie qu'alors, un mot de passe faux se corrige.
    if (f === null) {
      setValeur('');
      setMoyen('mot-de-passe');
    }
  };

  const demanderCode = async () => {
    if (!email) return;
    setEnCours(true);
    const f = await compte.requestProofCode(email);
    if (!vivant.current) return;
    setEnCours(false);
    dire(f);
    if (f === null) {
      setValeur('');
      setMoyen('code');
    }
  };

  const pret = moyen === 'code' ? /^\d{6}$/.test(valeur) : valeur.length > 0;

  return (
    <Modal visible={ouvert} animationType="slide" onRequestClose={fermer} transparent={false}>
      <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
        <View style={styles.contenu} accessibilityViewIsModal>
          <Text style={styles.titre} accessibilityRole="header">
            {t.reverifyTitle}
          </Text>
          <Text style={styles.intro}>
            {moyen === 'code' && email ? fill(t.reverifyCodeSent, { email }) : t.reverifyIntro}
          </Text>

          <Text style={styles.label}>
            {moyen === 'code' ? t.reverifyCodeLabel : t.reverifyPasswordLabel}
          </Text>
          <TextInput
            style={styles.champ}
            value={valeur}
            onChangeText={setValeur}
            accessibilityLabel={moyen === 'code' ? t.reverifyCodeLabel : t.reverifyPasswordLabel}
            autoCapitalize="none"
            autoCorrect={false}
            {...(moyen === 'code'
              ? {
                  keyboardType: 'number-pad' as const,
                  maxLength: 6,
                  textContentType: 'oneTimeCode' as const,
                  autoComplete: 'one-time-code' as const,
                }
              : {
                  secureTextEntry: true,
                  textContentType: 'password' as const,
                  autoComplete: 'current-password' as const,
                })}
          />
          {refus ? <MessageErreur texte={refus} /> : null}

          {email ? (
            <Lien
              texte={moyen === 'code' ? t.reverifyPasswordLink : t.reverifyCodeLink}
              surAppui={() => {
                if (moyen === 'code') {
                  setMoyen('mot-de-passe');
                  setValeur('');
                  setRefus(null);
                } else void demanderCode();
              }}
            />
          ) : null}

          <View style={styles.ressort} />
          <BoutonPrincipal
            libelle={t.reverifyPasswordButton}
            libelleAttente={LABELS[language].waiting}
            enCours={enCours}
            actif={pret && !enCours && !compte.state.offline}
            surAppui={() => void confirmer()}
          />
          <Pressable
            onPress={fermer}
            disabled={enCours}
            accessibilityRole="button"
            accessibilityState={{ disabled: enCours }}
            style={styles.annuler}
          >
            <Text style={styles.annulerTexte}>{t.reverifyCancel}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PALETTE.fond },
  contenu: { flex: 1, paddingHorizontal: SPACING.m, paddingTop: SPACING.l },
  titre: {
    fontFamily: SERIF,
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '500',
    color: PALETTE.texte,
  },
  intro: { marginTop: SPACING.s, fontSize: 16, lineHeight: 24, color: PALETTE.texteSecondaire },
  label: {
    marginTop: SPACING.l,
    marginBottom: SPACING.s,
    fontSize: 13,
    letterSpacing: 13 * 0.08,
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
  ressort: { flex: 1, minHeight: SPACING.m },
  annuler: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.s,
  },
  annulerTexte: { fontSize: 16, color: PALETTE.texteSecondaire },
});
