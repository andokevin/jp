/**
 * V2-7 (F7.4) — la feuille d'une taille épuisée : « Taille S : épuisée »,
 * « Nous vous prévenons dès qu'elle revient », « Me prévenir » ; une fois
 * demandée, le rang sur la liste, et « Ne plus me prévenir ».
 */
import { StyleSheet, Text, View } from 'react-native';
import { article } from '@jp/contracts';

import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { FeuilleModale } from '../../../composants/dialogue.js';
import { BoutonSecondaire } from '../../../composants/etats.js';
import { ESPACE, PALETTE } from '../../../composants/theme.js';
import type { UseAlerteVariante } from '../hooks/useAlerteVariante.js';
import type { LibellesAlertes } from '../libelles.js';
import { texteEtat } from '../vue.js';

export function FeuilleAlerte(props: {
  readonly l: LibellesAlertes;
  readonly a: UseAlerteVariante;
  readonly surConnexion: () => void;
}) {
  const { l, a } = props;
  const v = a.variante;
  if (!v) return null;
  const libelle = article.libelleVariante(v.size, v.color);
  const phrase = a.etat ? texteEtat(l, a.etat) : null;
  return (
    <FeuilleModale visible surFermeture={a.fermer}>
      <View style={styles.colonne}>
        <Text style={styles.titre} accessibilityRole="header">
          🔔 {l.epuisee(libelle)}
        </Text>
        <Text style={styles.texte}>{l.aide}</Text>
        {phrase ? (
          <Text style={styles.fort} accessibilityLiveRegion="polite">
            {phrase}
          </Text>
        ) : null}
        {a.echec ? <MessageErreur texte={l.erreur} /> : null}
        {!a.connecte ? (
          <BoutonPrincipal
            libelle={l.connexion}
            libelleAttente={l.connexion}
            enCours={false}
            actif
            surAppui={props.surConnexion}
          />
        ) : a.etat?.active && !a.etat.notified ? (
          <BoutonSecondaire
            libelle={l.nePlusPrevenir}
            surAppui={() => void a.annuler()}
            ton="neutre"
          />
        ) : (
          <BoutonPrincipal
            libelle={l.mePrevenir}
            libelleAttente={l.mePrevenir}
            enCours={a.enCours}
            actif={!a.enCours && a.etat !== null}
            surAppui={() => void a.demander()}
          />
        )}
        <Text style={styles.petit}>{l.ordre}</Text>
      </View>
    </FeuilleModale>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: ESPACE.m, paddingBottom: ESPACE.m },
  titre: { fontSize: 20, fontWeight: '700', color: PALETTE.texte },
  texte: { fontSize: 15, lineHeight: 21, color: PALETTE.texte },
  fort: { fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  petit: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
});
