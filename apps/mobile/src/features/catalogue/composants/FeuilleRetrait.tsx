/**
 * Lot R — la feuille « Retirer mon argent » : le montant (prérempli avec le
 * disponible), la destination masquée, le délai, puis la demande.
 *
 * Le montant est contrôlé ici avant tout envoi (minimum, disponible) : la
 * personne lit la faute sous le champ, sans aller-retour. Le serveur refait
 * les mêmes contrôles sous verrou — c'est lui qui fait foi ; son message est
 * affiché tel quel s'il refuse.
 */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { payment } from '@jp/contracts';

import { BoutonTexte } from '../../../composants/boutons.js';
import { BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { FeuilleModale } from '../../../composants/dialogue.js';
import { PALETTE } from '../../../composants/theme.js';
import { fauteMontant, lireMontant, montantArgent, texteFaute } from '../argent-vue.js';
import type { LibellesArticle } from '../libelles.js';

export function FeuilleRetrait(props: {
  readonly l: LibellesArticle;
  readonly visible: boolean;
  readonly disponible: number;
  readonly regles: payment.WithdrawalRules;
  readonly surFermeture: () => void;
  /** Rend le message d'erreur à afficher, ou `null` si la demande est partie. */
  readonly surDemander: (montant: number) => Promise<string | null>;
}) {
  const { l, regles } = props;
  const [texte, setTexte] = useState(String(props.disponible));
  const [vu, setVu] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);

  const montant = lireMontant(texte);
  const faute = fauteMontant(montant, props.disponible, regles.minimumAriary);

  const demander = () => {
    setVu(true);
    if (faute !== null || montant === null) return;
    setEnvoi(true);
    setRefus(null);
    void props.surDemander(montant).then((message) => {
      setEnvoi(false);
      if (message) setRefus(message);
    });
  };

  return (
    <FeuilleModale visible={props.visible} surFermeture={props.surFermeture}>
      <View style={styles.colonne}>
        <Text style={styles.titre} accessibilityRole="header">
          {l.retirerTitre}
        </Text>
        <ChampTexte
          label={l.retirerMontant}
          valeur={texte}
          exemple={String(regles.minimumAriary)}
          enErreur={vu && faute !== null}
          surSaisie={(v) => {
            setTexte(v);
            setRefus(null);
          }}
          keyboardType="number-pad"
          unite="Ar"
          onSubmitEditing={demander}
        />
        {vu && faute !== null ? (
          <MessageErreur texte={texteFaute(faute, props.disponible, regles.minimumAriary, l)} />
        ) : (
          <Text style={styles.aide}>
            {l.retraitMinimum.replace('{montant}', montantArgent(regles.minimumAriary))}
          </Text>
        )}
        <BoutonTexte
          texte={`${l.retirerTout} · ${montantArgent(props.disponible)}`}
          surAppui={() => setTexte(String(props.disponible))}
        />
        {regles.destination ? (
          <Text style={styles.texte}>{l.retirerVers.replace('{numero}', regles.destination)}</Text>
        ) : null}
        <Text style={styles.aide}>
          {l.retirerDelai.replace('{heures}', String(regles.delayHours))}
        </Text>
        {refus ? <MessageErreur texte={refus} /> : null}
        <BoutonPrincipal
          libelle={l.retirerConfirmer}
          libelleAttente={l.retirerEnvoi}
          enCours={envoi}
          actif={!envoi}
          surAppui={demander}
        />
        <BoutonTexte texte={l.retirerAnnuler} surAppui={props.surFermeture} actif={!envoi} />
      </View>
    </FeuilleModale>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: 12 },
  titre: { fontSize: 20, fontWeight: '700', color: PALETTE.texte },
  texte: { fontSize: 15, color: PALETTE.texte },
  aide: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
});
