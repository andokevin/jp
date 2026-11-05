/**
 * V2-4a (F2.1, F2.3) — « Préparer un direct » : un titre, quand, et les
 * articles en ligne choisis pour la soirée (l'ordre de choix est l'ordre du
 * direct). La création part sous une clé gardée tant que la saisie ne change
 * pas : un appui rejoué après une coupure rend le même direct.
 */
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { live as contrat, type article } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesDirect } from '../libelles.js';
import { basculerArticle, debutDe, QUANDS, type QuandDirect } from '../vue.js';

export function EcranPreparerDirect(props: {
  readonly l: LibellesDirect;
  /** Les articles de la boutique ; seuls les « en ligne » se choisissent. */
  readonly articles: readonly article.ArticleListItem[] | null;
  readonly prix: (n: number) => string;
  readonly surCreer: (saisie: contrat.LiveCreate) => Promise<void>;
  readonly surRetour: () => void;
}) {
  const { l } = props;
  const [titre, setTitre] = useState('');
  const [quand, setQuand] = useState<QuandDirect>('maintenant');
  const [choisis, setChoisis] = useState<readonly string[]>([]);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const enLigne = (props.articles ?? []).filter((a) => a.status === 'online');

  const creer = async () => {
    setEnvoi(true);
    setErreur(null);
    try {
      const debut = debutDe(quand, new Date());
      await props.surCreer({
        title: titre.trim(),
        articleIds: [...choisis],
        ...(debut ? { scheduledStartAt: debut } : {}),
      });
    } catch (e) {
      setErreur(e instanceof Error && e.message ? e.message : l.erreur);
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <PageVerification
      titre={l.preparer}
      horsLigne={false}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
      pied={
        <View style={styles.pied}>
          {erreur ? <MessageErreur texte={erreur} /> : null}
          <BoutonPrincipal
            libelle={l.creer}
            libelleAttente={l.creer}
            enCours={envoi}
            actif={titre.trim().length > 0 && !envoi}
            surAppui={() => void creer()}
          />
        </View>
      }
    >
      <ChampTexte
        label={l.titre}
        valeur={titre}
        exemple={l.titreExemple}
        enErreur={false}
        surSaisie={setTitre}
        maxLength={contrat.LIVE_TITLE_MAX}
      />
      <Text style={styles.sousTitre}>{l.quand}</Text>
      <View style={styles.puces}>
        {QUANDS.map((q) => (
          <Pressable
            key={q}
            onPress={() => setQuand(q)}
            accessibilityRole="button"
            accessibilityState={{ selected: quand === q }}
            style={[styles.puce, quand === q && styles.puceChoisie]}
          >
            <Text style={[styles.puceTexte, quand === q && styles.puceTexteChoisie]}>
              {quand === q ? `✓ ${l.quands[q]}` : l.quands[q]}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.sousTitre}>
        {l.articlesSoiree} · {l.prepares(choisis.length)}
      </Text>
      {props.articles === null ? <Text style={styles.gris}>{l.chargement}</Text> : null}
      {props.articles !== null && enLigne.length === 0 ? (
        <Text style={styles.gris}>{l.aucunArticleEnLigne}</Text>
      ) : null}
      {enLigne.map((a) => {
        const rang = choisis.indexOf(a.id);
        return (
          <Pressable
            key={a.id}
            onPress={() => setChoisis((x) => basculerArticle(x, a.id))}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: rang >= 0 }}
            style={[styles.ligne, rang >= 0 && styles.ligneChoisie]}
          >
            {a.photo ? (
              <Image source={{ uri: a.photo }} style={styles.vignette} />
            ) : (
              <View style={[styles.vignette, styles.sansImage]} />
            )}
            <View style={styles.textes}>
              <Text style={styles.nom} numberOfLines={1}>
                {a.name}
              </Text>
              <Text style={styles.gris}>{props.prix(a.priceAriary)}</Text>
            </View>
            <Text style={styles.rang}>{rang >= 0 ? `✓ ${rang + 1}` : ''}</Text>
          </Pressable>
        );
      })}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  pied: { gap: ESPACE.s },
  sousTitre: { marginTop: ESPACE.m, fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.s, marginTop: ESPACE.s },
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
  ligne: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.m,
    padding: ESPACE.s,
    marginTop: ESPACE.s,
    borderRadius: RAYONS.carte,
    borderWidth: 1.5,
    borderColor: PALETTE.bordure,
  },
  ligneChoisie: { borderColor: PALETTE.action },
  vignette: { width: 48, height: 48, borderRadius: RAYONS.carte },
  sansImage: { backgroundColor: PALETTE.fondBandeau },
  textes: { flex: 1, gap: 2 },
  nom: { fontSize: 15, fontWeight: '600', color: PALETTE.texte },
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  rang: {
    fontSize: 15,
    fontWeight: '700',
    color: PALETTE.action,
    minWidth: 32,
    textAlign: 'right',
  },
});
