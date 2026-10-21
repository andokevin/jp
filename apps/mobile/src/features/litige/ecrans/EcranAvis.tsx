/**
 * F6.1 — « Votre avis » : cinq étoiles larges (pour le pouce), la taille
 * (facultative), un commentaire (facultatif). Seule une commande reçue se
 * note ; le prénom est affiché, jamais les coordonnées.
 */
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { dispute } from '@jp/contracts';

import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import type { UseAvis } from '../hooks/useAvis.js';
import type { LibellesLitige } from '../libelles.js';
import { erreurAvis } from '../vue.js';

export function EcranAvis(props: {
  readonly l: LibellesLitige;
  readonly avis: UseAvis;
  readonly surRetour: () => void;
}) {
  const { l, avis: a } = props;
  return (
    <PageVerification
      titre={l.avisTitre}
      horsLigne={false}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {a.publie ? (
        <View style={styles.colonne}>
          <Text style={styles.merci} accessibilityLiveRegion="polite">
            {l.avisMerci}
          </Text>
          <Pressable onPress={props.surRetour} accessibilityRole="button" style={styles.cible}>
            <Text style={[styles.lien, styles.centre]}>OK</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.colonne}>
          <Text style={styles.titre}>{l.avisNote}</Text>
          <View style={styles.etoiles} accessibilityRole="radiogroup">
            {[1, 2, 3, 4, 5].map((n) => {
              const plein = a.note !== null && n <= a.note;
              return (
                <Pressable
                  key={n}
                  onPress={() => a.choisirNote(n)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: a.note === n }}
                  accessibilityLabel={l.etoilesLu.replace('{n}', String(n))}
                  style={styles.etoile}
                >
                  <Text style={[styles.etoileTexte, plein && styles.etoilePleine]}>
                    {plein ? '★' : '☆'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.titre}>{l.avisTaille}</Text>
          <View style={styles.puces} accessibilityRole="radiogroup">
            {dispute.SIZE_FITS.map((t) => {
              const choisi = a.taille === t;
              return (
                <Pressable
                  key={t}
                  onPress={() => a.choisirTaille(t)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: choisi }}
                  style={[styles.puce, choisi && styles.puceChoisie]}
                >
                  <Text style={[styles.texte, choisi && styles.fort]}>{l.tailles[t]}</Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            style={styles.zone}
            value={a.texte}
            onChangeText={a.saisirTexte}
            placeholder={l.avisCommentaire}
            placeholderTextColor={PALETTE.texteSecondaire}
            accessibilityLabel={l.avisCommentaire}
            maxLength={dispute.REVIEW_TEXT_MAX}
            multiline
            textAlignVertical="top"
          />
          <BoutonPrincipal
            libelle={l.avisPublier}
            libelleAttente={l.envoi}
            enCours={a.enCours}
            actif={a.pret && !a.enCours}
            surAppui={() => void a.publier()}
          />
          {a.erreur ? <MessageErreur texte={erreurAvis(a.erreur, l)} /> : null}
          <Text style={[styles.petit, styles.centre]}>{l.avisPied}</Text>
        </View>
      )}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: 14 },
  titre: { fontSize: 16, fontWeight: '700', color: PALETTE.texte },
  texte: { fontSize: 15, color: PALETTE.texte },
  fort: { fontWeight: '700', color: PALETTE.action },
  petit: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
  centre: { textAlign: 'center' },
  merci: { fontSize: 17, lineHeight: 24, color: PALETTE.texte, textAlign: 'center' },
  etoiles: { flexDirection: 'row', justifyContent: 'space-between' },
  etoile: { minWidth: 52, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  etoileTexte: { fontSize: 40, color: PALETTE.texteSecondaire },
  etoilePleine: { color: PALETTE.action },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  puce: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  puceChoisie: { borderColor: PALETTE.action },
  zone: {
    minHeight: 96,
    padding: 12,
    fontSize: 15,
    color: PALETTE.texte,
    borderRadius: RAYONS.champ,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  cible: { minHeight: 48, justifyContent: 'center' },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
});
