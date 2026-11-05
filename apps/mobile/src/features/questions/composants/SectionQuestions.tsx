/**
 * V2-6 (F1.20) — « Questions (3) » sous une fiche : les trois premières (les
 * répondues devant), « Voir les n questions », la réponse de la boutique en
 * retrait, et le champ « Posez votre question ». Le filtre refuse un numéro
 * ou une autre messagerie AVANT l'envoi, avec la phrase qui dit quoi faire.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { question } from '@jp/contracts';

import { ESPACE, HAUTEUR_CONTROLE, PALETTE, RAYONS } from '../../../composants/index.js';
import type { UseQuestionsFiche } from '../hooks/useQuestionsFiche.js';
import type { LibellesQuestions } from '../libelles.js';
import { auteurQuestion, dateCourte, refusLocal, visibles } from '../vue.js';

export function SectionQuestions(props: {
  readonly l: LibellesQuestions;
  readonly q: UseQuestionsFiche;
  /** L'article est en ligne : on peut poser une question (masqué : lecture seule). */
  readonly ouvert: boolean;
  readonly surConnexion: () => void;
}) {
  const { l, q } = props;
  const [deplie, setDeplie] = useState(false);
  const [texte, setTexte] = useState('');
  const [envoyee, setEnvoyee] = useState(false);
  const local = texte.trim() ? refusLocal(l, texte) : null;
  const refusServeur =
    q.refus === 'coordonnees' || q.refus === 'sortie'
      ? l.refus[q.refus]
      : q.refus === 'erreur'
        ? l.erreur
        : q.refus;
  const e = q.etat;
  const count = e.etat === 'pret' ? e.page.count : 0;

  const envoyer = async () => {
    const t = texte.trim();
    if (!t || local) return;
    if (await q.poser(t)) {
      setTexte('');
      setEnvoyee(true);
    }
  };

  return (
    <View style={styles.bloc}>
      <Text style={styles.titre} accessibilityRole="header">
        {l.titre(count)}
      </Text>
      {e.etat === 'chargement' ? <Text style={styles.gris}>{l.chargement}</Text> : null}
      {e.etat === 'erreur' ? (
        <Pressable onPress={q.lire} accessibilityRole="button" style={styles.lienBloc}>
          <Text style={styles.gris}>{e.horsLigne ? l.horsLigne : l.erreur}</Text>
          <Text style={styles.lien}>{l.reessayer}</Text>
        </Pressable>
      ) : null}
      {e.etat === 'pret' && e.page.elements.length === 0 ? (
        <Text style={styles.gris}>{l.aucune}</Text>
      ) : null}
      {e.etat === 'pret'
        ? visibles(e.page.elements, deplie).map((x) => (
            <View key={x.id} style={styles.question}>
              <Text style={styles.auteur}>
                {auteurQuestion(l, x)} · {dateCourte(l, x.at)}
              </Text>
              <Text style={styles.texte}>{x.text}</Text>
              {x.reply ? (
                <View style={styles.reponse}>
                  <Text style={styles.auteurBoutique}>✓ {l.reponseBoutique}</Text>
                  <Text style={styles.texte}>{x.reply.text}</Text>
                </View>
              ) : (
                <Text style={styles.petit}>{l.enAttente}</Text>
              )}
            </View>
          ))
        : null}
      {e.etat === 'pret' && e.page.elements.length > question.QUESTIONS_VISIBLES ? (
        <Pressable
          onPress={() => setDeplie((d) => !d)}
          accessibilityRole="button"
          style={styles.lienBloc}
        >
          <Text style={styles.lien}>{deplie ? l.reduire : l.voirToutes(count)}</Text>
        </Pressable>
      ) : null}
      {deplie && e.etat === 'pret' && e.page.curseurSuivant ? (
        <Pressable
          onPress={() => void q.suite()}
          accessibilityRole="button"
          style={styles.lienBloc}
        >
          <Text style={styles.lien}>{l.voirPlus}</Text>
        </Pressable>
      ) : null}

      {!props.ouvert ? null : q.connecte ? (
        <View style={styles.saisie}>
          <View style={styles.rangee}>
            <TextInput
              value={texte}
              onChangeText={(t) => {
                setTexte(t);
                setEnvoyee(false);
              }}
              placeholder={l.poser}
              placeholderTextColor={PALETTE.texteSecondaire}
              maxLength={question.QUESTION_MAX}
              multiline
              accessibilityLabel={l.poser}
              accessibilityHint={l.publique}
              style={styles.champ}
            />
            <Pressable
              onPress={() => void envoyer()}
              disabled={q.envoi || !texte.trim() || local !== null}
              accessibilityRole="button"
              accessibilityState={{ disabled: q.envoi || !texte.trim() || local !== null }}
              style={styles.envoyer}
            >
              <Text style={[styles.envoyerTexte, (!texte.trim() || local) && styles.eteint]}>
                {l.envoyer}
              </Text>
            </Pressable>
          </View>
          {local || refusServeur ? (
            <Text style={styles.refus} accessibilityLiveRegion="polite">
              {local ?? refusServeur}
            </Text>
          ) : envoyee ? (
            <Text style={styles.ok} accessibilityLiveRegion="polite">
              {l.envoyee}
            </Text>
          ) : (
            <Text style={styles.petit}>{l.publique}</Text>
          )}
        </View>
      ) : (
        <Pressable onPress={props.surConnexion} accessibilityRole="link" style={styles.lienBloc}>
          <Text style={styles.lien}>{l.connexion}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: ESPACE.s, marginTop: ESPACE.l },
  titre: { fontSize: 18, fontWeight: '700', color: PALETTE.texte },
  question: {
    gap: 4,
    paddingVertical: ESPACE.s,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.bordure,
  },
  auteur: { fontSize: 13, fontWeight: '600', color: PALETTE.texteSecondaire },
  auteurBoutique: { fontSize: 13, fontWeight: '700', color: PALETTE.identite },
  texte: { fontSize: 15, lineHeight: 21, color: PALETTE.texte },
  reponse: {
    marginLeft: ESPACE.m,
    paddingLeft: ESPACE.s,
    gap: 2,
    borderLeftWidth: 2,
    borderLeftColor: PALETTE.identite,
  },
  petit: { fontSize: 13, color: PALETTE.texteSecondaire },
  gris: { fontSize: 14, color: PALETTE.texteSecondaire },
  lienBloc: { minHeight: 48, justifyContent: 'center' },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
  saisie: { gap: ESPACE.xs, marginTop: ESPACE.s },
  rangee: { flexDirection: 'row', alignItems: 'flex-end', gap: ESPACE.s },
  champ: {
    flex: 1,
    minHeight: HAUTEUR_CONTROLE,
    maxHeight: 120,
    paddingHorizontal: ESPACE.m,
    paddingVertical: ESPACE.s,
    borderRadius: RAYONS.champ,
    borderWidth: 1.5,
    borderColor: PALETTE.bordure,
    fontSize: 15,
    color: PALETTE.texte,
  },
  envoyer: { minHeight: 48, minWidth: 48, justifyContent: 'center', paddingHorizontal: ESPACE.s },
  envoyerTexte: { fontSize: 15, fontWeight: '700', color: PALETTE.action },
  eteint: { color: PALETTE.texteSecondaire },
  refus: { fontSize: 14, lineHeight: 20, color: PALETTE.danger },
  ok: { fontSize: 14, color: PALETTE.succes },
});
