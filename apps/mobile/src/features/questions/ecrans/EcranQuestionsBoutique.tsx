/**
 * V2-6 (F1.20) — « Questions des clientes », côté boutique : « À répondre »
 * (les publiées sans réponse) ou « Toutes ». Chaque carte : l'article, la
 * question, le champ de réponse (visible par toutes), « Masquer ».
 */
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { question } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import { EtatChargement, EtatErreur, EtatVide } from '../../../composants/etats.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { UseQuestionsBoutique } from '../hooks/useQuestionsBoutique.js';
import type { LibellesQuestions } from '../libelles.js';
import { dateCourte, refusLocal } from '../vue.js';

export function EcranQuestionsBoutique(props: {
  readonly l: LibellesQuestions;
  readonly q: UseQuestionsBoutique;
  readonly surArticle: (id: string) => void;
  readonly surRetour: () => void;
}) {
  const { l, q } = props;
  const e = q.etat;
  const nb = e.etat === 'pret' ? e.page.unanswered : 0;
  return (
    <PageVerification
      titre={l.ecranTitre}
      horsLigne={e.etat === 'erreur' && e.horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      <View style={styles.puces}>
        {question.QUESTION_FILTERS.map((f) => {
          const choisi = q.filtre === f;
          return (
            <Pressable
              key={f}
              onPress={() => q.choisir(f)}
              accessibilityRole="button"
              accessibilityState={{ selected: choisi }}
              style={[styles.puce, choisi && styles.puceChoisie]}
            >
              <Text style={[styles.puceTexte, choisi && styles.puceTexteChoisie]}>
                {choisi ? '✓ ' : ''}
                {f === 'sans_reponse' ? l.aRepondre(nb) : l.toutes}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {q.erreur ? (
        <Text style={styles.refus}>
          {q.erreur === 'coordonnees' || q.erreur === 'sortie' ? l.refus[q.erreur] : l.erreur}
        </Text>
      ) : null}
      {e.etat === 'chargement' ? <EtatChargement texte={l.chargement} /> : null}
      {e.etat === 'erreur' ? (
        <EtatErreur
          texte={e.horsLigne ? l.horsLigne : l.erreur}
          horsLigne={e.horsLigne}
          reessayer={l.reessayer}
          surReessayer={q.lire}
        />
      ) : null}
      {e.etat === 'pret' && e.page.elements.length === 0 ? (
        <EtatVide titre={l.aucuneARepondre} aide={l.aucuneARepondreAide} />
      ) : null}
      {e.etat === 'pret'
        ? e.page.elements.map((x) => (
            <CarteQuestion key={x.id} l={l} x={x} q={q} surArticle={props.surArticle} />
          ))
        : null}
    </PageVerification>
  );
}

function CarteQuestion(props: {
  readonly l: LibellesQuestions;
  readonly x: question.QuestionOwn;
  readonly q: UseQuestionsBoutique;
  readonly surArticle: (id: string) => void;
}) {
  const { l, x, q } = props;
  const [ouvert, setOuvert] = useState(x.reply === null);
  const [texte, setTexte] = useState(x.reply?.text ?? '');
  const [envoi, setEnvoi] = useState(false);
  const local = texte.trim() ? refusLocal(l, texte) : null;
  const envoyer = async () => {
    if (!texte.trim() || local) return;
    setEnvoi(true);
    if (await q.repondre(x, texte.trim())) setOuvert(false);
    setEnvoi(false);
  };
  return (
    <View style={[styles.carte, x.hidden && styles.masquee]}>
      <Pressable
        onPress={() => props.surArticle(x.article.id)}
        accessibilityRole="link"
        style={styles.article}
      >
        {x.article.thumb ? (
          <Image source={{ uri: x.article.thumb }} style={styles.vignette} />
        ) : (
          <View style={[styles.vignette, styles.sansImage]} />
        )}
        <Text style={styles.nomArticle} numberOfLines={1}>
          {x.article.name}
        </Text>
      </Pressable>
      <Text style={styles.auteur}>
        {x.author ?? l.cliente} · {dateCourte(l, x.at)}
        {x.hidden ? ` · ${l.masquee}` : ''}
      </Text>
      <Text style={styles.texte}>{x.text}</Text>
      {x.reply && !ouvert ? (
        <View style={styles.reponse}>
          <Text style={styles.auteurBoutique}>✓ {l.reponseBoutique}</Text>
          <Text style={styles.texte}>{x.reply.text}</Text>
        </View>
      ) : null}
      {ouvert ? (
        <View style={styles.saisie}>
          <TextInput
            value={texte}
            onChangeText={setTexte}
            placeholder={l.votreReponse}
            placeholderTextColor={PALETTE.texteSecondaire}
            maxLength={question.REPONSE_MAX}
            multiline
            accessibilityLabel={l.votreReponse}
            style={styles.champ}
          />
          {local ? <Text style={styles.refus}>{local}</Text> : null}
        </View>
      ) : null}
      <View style={styles.actions}>
        {ouvert ? (
          <Pressable
            onPress={() => void envoyer()}
            disabled={envoi || !texte.trim() || local !== null}
            accessibilityRole="button"
            style={styles.action}
          >
            <Text style={[styles.lien, (!texte.trim() || local) && styles.eteint]}>
              {l.repondre}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => setOuvert(true)}
            accessibilityRole="button"
            style={styles.action}
          >
            <Text style={styles.lien}>{l.modifierReponse}</Text>
          </Pressable>
        )}
        <Pressable
          onPress={() => void q.moderer(x)}
          accessibilityRole="button"
          style={styles.action}
        >
          <Text style={styles.lienNeutre}>{x.hidden ? l.retablir : l.masquer}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  puces: { flexDirection: 'row', gap: ESPACE.s, marginBottom: ESPACE.m },
  puce: {
    minHeight: 40,
    paddingHorizontal: ESPACE.m,
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1.5,
    borderColor: PALETTE.bordure,
  },
  puceChoisie: { borderColor: PALETTE.action, backgroundColor: PALETTE.action },
  puceTexte: { fontSize: 14, color: PALETTE.texte },
  puceTexteChoisie: { color: PALETTE.texteInverse, fontWeight: '700' },
  carte: {
    gap: ESPACE.xs,
    padding: ESPACE.m,
    marginBottom: ESPACE.m,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  masquee: { opacity: 0.6 },
  article: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.s, minHeight: 44 },
  vignette: { width: 40, height: 40, borderRadius: RAYONS.carte },
  sansImage: { backgroundColor: PALETTE.fondBandeau },
  nomArticle: { flex: 1, fontSize: 15, fontWeight: '700', color: PALETTE.texte },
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
  saisie: { gap: ESPACE.xs },
  champ: {
    minHeight: 80,
    padding: ESPACE.s,
    borderRadius: RAYONS.champ,
    borderWidth: 1.5,
    borderColor: PALETTE.bordure,
    fontSize: 15,
    color: PALETTE.texte,
    textAlignVertical: 'top',
  },
  actions: { flexDirection: 'row', gap: ESPACE.m },
  action: { minHeight: 48, justifyContent: 'center' },
  lien: { fontSize: 15, fontWeight: '700', color: PALETTE.action },
  lienNeutre: { fontSize: 15, fontWeight: '600', color: PALETTE.texteSecondaire },
  eteint: { color: PALETTE.texteSecondaire },
  refus: { fontSize: 14, lineHeight: 20, color: PALETTE.danger },
});
