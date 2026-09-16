/**
 * Écran A — « Vérifier ma boutique », le seul formulaire du parcours
 *
 * **Deux champs, et c'est tout ce que JP demande.** La pièce et le visage se
 * photographient chez le prestataire *(`DP-17`)* : ce qui reste ici, c'est ce
 * que lui ne peut pas savoir — le numéro qui recevra les ventes, et le nom du
 * titulaire de ce compte.
 *
 * **Le nom est demandé AVANT la pièce, pas après.** Il part au prestataire
 * comme valeur attendue *(décision D6)* : le demander après reviendrait à
 * laisser ajuster son nom une fois qu'on a vu ce que le document a donné,
 * c'est-à-dire à vider le contrôle de son sens.
 *
 * Les pièces de formulaire viennent de `features/identite/composants` plutôt
 * que d'être réécrites : un second `ChampTexte` divergerait du premier au
 * premier correctif d'accessibilité, et c'est le genre d'écart qui ne se voit
 * que sur l'appareil de quelqu'un d'autre.
 */
import { StyleSheet, Text, View } from 'react-native';
import { VERIFICATION_LABELS, type ScreenLanguage } from '@jp/identite';

import {
  Aide,
  BoutonPrincipal,
  ChampTexte,
  MessageErreur,
} from '../../identite/composants/champs.js';
import { ESPACE, PALETTE } from '../../identite/theme.js';
import { CarteAvis } from '../composants/blocs.js';
import { Ressort } from '../composants/cadre.js';

export function EcranDepot({
  language,
  msisdn,
  holder,
  pending,
  offline,
  erreur,
  actif,
  surMsisdn,
  surHolder,
  surEnvoi,
}: {
  readonly language: ScreenLanguage;
  readonly msisdn: string;
  readonly holder: string;
  readonly pending: boolean;
  readonly offline: boolean;
  readonly erreur: string | null;
  readonly actif: boolean;
  readonly surMsisdn: (valeur: string) => void;
  readonly surHolder: (valeur: string) => void;
  readonly surEnvoi: () => void;
}) {
  const t = VERIFICATION_LABELS[language];

  return (
    <>
      <Text style={styles.soutien}>{t.depositSupport}</Text>

      {/*
       * La progression dit « 1 / 2 » et non « 1 / 5 » : depuis `DP-17`, il n'y
       * a plus que deux pas chez nous. Annoncer cinq étapes puis en tenir deux
       * ferait douter du reste.
       */}
      <View style={styles.progression}>
        <View style={styles.rail}>
          <View style={styles.remplissage} />
        </View>
        <Text style={styles.etape}>{t.depositStep}</Text>
      </View>

      <ChampTexte
        label={t.msisdnLabel}
        exemple={t.msisdnExample}
        valeur={msisdn}
        enErreur={erreur !== null}
        surSaisie={surMsisdn}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
      />
      <Aide texte={t.msisdnHelp} />

      <ChampTexte
        label={t.holderLabel}
        exemple={t.holderExample}
        valeur={holder}
        enErreur={erreur !== null}
        surSaisie={surHolder}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        onSubmitEditing={surEnvoi}
      />
      <Aide texte={t.holderHelp} />

      {erreur ? <MessageErreur texte={erreur} /> : null}

      <CarteAvis texte={t.compareNotice} />

      <Ressort />

      <BoutonPrincipal
        libelle={t.depositButton}
        libelleAttente={t.waiting}
        enCours={pending}
        // Hors ligne éteint le bouton : le parcours qui suit s'ouvre dans un
        // navigateur et demande du réseau de bout en bout.
        actif={actif && !offline}
        surAppui={surEnvoi}
      />
    </>
  );
}

const styles = StyleSheet.create({
  soutien: { marginTop: 10, fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  progression: { marginTop: 18, gap: 8 },
  rail: { height: 4, borderRadius: 2, backgroundColor: PALETTE.bordure, overflow: 'hidden' },
  remplissage: { width: '50%', height: 4, borderRadius: 2, backgroundColor: PALETTE.action },
  etape: { fontSize: 12, fontWeight: '600', color: PALETTE.action },
  ressort: { flex: 1, minHeight: ESPACE.m },
});
