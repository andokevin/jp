/**
 * « Mes articles » — F1.1, design §4
 *
 * Une ligne par article : la vignette « liste » (jamais le détail, C1), le
 * nom, le prix, la quantité et la pastille d'état. Deux actions en tête :
 * « Nouvel article » et « Création express » ; puis le lien « Stock » (F1.6).
 */
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { article, Page } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import { messageErreur } from '../erreur.js';
import { formaterPrix } from '../formulaire.js';
import type { Charge } from '../hooks/useCatalogue.js';
import { useHorsLigne } from '../hooks/useHorsLigne.js';
import { libelleEtat, type LibellesArticle } from '../libelles.js';

export function EcranMesArticles(props: {
  readonly l: LibellesArticle;
  readonly titre: string;
  readonly liste: Charge<Page<article.ArticleListItem>>;
  readonly surRecharger: () => void;
  readonly surNouvel: () => void;
  readonly surExpress: () => void;
  /** F1.6 — l'écran « Stock ». */
  readonly surStock: () => void;
  readonly surOuvrir: (id: string) => void;
  readonly surRetour: () => void;
}) {
  const { l, liste } = props;
  const horsLigne = useHorsLigne();
  return (
    <PageVerification
      titre={props.titre}
      horsLigne={horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      <BoutonPrincipal
        libelle={l.nouvel}
        libelleAttente={l.nouvel}
        enCours={false}
        actif
        surAppui={props.surNouvel}
      />
      <Pressable onPress={props.surExpress} accessibilityRole="button" style={styles.secondaire}>
        <Text style={styles.secondaireTexte}>⚡ {l.express}</Text>
      </Pressable>
      <Pressable onPress={props.surStock} accessibilityRole="link" style={styles.secondaire}>
        <Text style={styles.secondaireTexte}>{l.stock} ›</Text>
      </Pressable>
      {liste.etat === 'chargement' ? <Text style={styles.gris}>{l.chargement}</Text> : null}
      {liste.etat === 'erreur' ? (
        <View>
          <MessageErreur texte={messageErreur(l, liste.erreur)} />
          <Pressable
            onPress={props.surRecharger}
            accessibilityRole="button"
            style={styles.secondaire}
          >
            <Text style={styles.secondaireTexte}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : null}
      {liste.etat === 'pret' && liste.donnee.elements.length === 0 ? (
        <Text style={styles.gris}>{l.aucunArticle}</Text>
      ) : null}
      {liste.etat === 'pret' ? (
        <FlatList
          scrollEnabled={false}
          data={liste.donnee.elements}
          keyExtractor={(a) => a.id}
          renderItem={({ item }) => (
            <Ligne l={l} article={item} surAppui={() => props.surOuvrir(item.id)} />
          )}
        />
      ) : null}
    </PageVerification>
  );
}

function Ligne({
  l,
  article: a,
  surAppui,
}: {
  readonly l: LibellesArticle;
  readonly article: article.ArticleListItem;
  readonly surAppui: () => void;
}) {
  return (
    <Pressable onPress={surAppui} accessibilityRole="button" style={styles.ligne}>
      {a.photo ? (
        <Image source={{ uri: a.photo }} style={styles.vignette} accessibilityIgnoresInvertColors />
      ) : (
        <View style={[styles.vignette, styles.vignetteVide]} />
      )}
      <View style={styles.textes}>
        <Text style={styles.nom} numberOfLines={1}>
          {a.name}
        </Text>
        <Text style={styles.gris}>
          {formaterPrix(a.priceAriary)} · {l.enStock(a.stock)}
        </Text>
      </View>
      <Text style={styles.pastille}>{libelleEtat(l, a.status)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  secondaire: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  secondaireTexte: { fontSize: 16, fontWeight: '600', color: PALETTE.texte },
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  ligne: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.m,
    paddingVertical: ESPACE.s,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.bordure,
  },
  vignette: { width: 56, height: 56, borderRadius: RAYONS.case / 2 },
  vignetteVide: { backgroundColor: PALETTE.fondBandeau },
  textes: { flex: 1, gap: 2 },
  nom: { fontSize: 16, fontWeight: '600', color: PALETTE.texte },
  pastille: {
    fontSize: 12,
    fontWeight: '600',
    color: PALETTE.texteSecondaire,
    paddingHorizontal: ESPACE.s,
    paddingVertical: 2,
    borderRadius: RAYONS.pilule,
    backgroundColor: PALETTE.fondBandeau,
    overflow: 'hidden',
  },
});
