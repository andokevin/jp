/**
 * Lot P — la feuille « Payer avec MVola » : le numéro qui reçoit la demande.
 *
 * Contrôlé avant tout envoi (034 ou 038, `payment.numeroMvola`) ; le serveur
 * refait le contrôle et C4M le sien — leur refus s'affiche tel quel.
 */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { payment } from '@jp/contracts';

import { BoutonTexte } from '../../../composants/boutons.js';
import { BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { FeuilleModale } from '../../../composants/dialogue.js';
import { PALETTE } from '../../../composants/theme.js';
import type { LibellesCommande } from '../libelles.js';

export function FeuilleMvola(props: {
  readonly l: LibellesCommande;
  readonly enCours: boolean;
  readonly erreur: string | null;
  readonly surFermeture: () => void;
  /** Le numéro saisi, tel quel : le serveur le normalise. */
  readonly surEnvoyer: (numero: string) => void;
}) {
  const { l } = props;
  const [numero, setNumero] = useState('');
  const [vu, setVu] = useState(false);
  const valide = payment.numeroMvola(numero) !== null;

  const envoyer = () => {
    setVu(true);
    if (valide) props.surEnvoyer(numero);
  };

  return (
    <FeuilleModale visible surFermeture={props.surFermeture}>
      <View style={styles.colonne}>
        <Text style={styles.titre} accessibilityRole="header">
          {l.mvolaTitre}
        </Text>
        <ChampTexte
          label={l.mvolaNumero}
          valeur={numero}
          exemple={l.mvolaExemple}
          enErreur={vu && !valide}
          surSaisie={setNumero}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          onSubmitEditing={envoyer}
        />
        {vu && !valide ? <MessageErreur texte={l.mvolaNumeroInvalide} /> : null}
        <Text style={styles.aide}>{l.mvolaAide}</Text>
        {props.erreur ? <MessageErreur texte={props.erreur} /> : null}
        <BoutonPrincipal
          libelle={l.mvolaEnvoyer}
          libelleAttente={l.envoi}
          enCours={props.enCours}
          actif={!props.enCours}
          surAppui={envoyer}
        />
        <BoutonTexte texte={l.mvolaAnnuler} surAppui={props.surFermeture} actif={!props.enCours} />
      </View>
    </FeuilleModale>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: 12 },
  titre: { fontSize: 20, fontWeight: '700', color: PALETTE.texte },
  aide: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
});
