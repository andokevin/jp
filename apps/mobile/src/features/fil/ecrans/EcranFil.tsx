/**
 * V2-5 — le fil « Abonnements » (F7.17) : une carte par direct, par groupe de
 * nouveautés d'une boutique un jour donné, par promotion. Chaque carte mène à
 * quelque chose d'achetable. Fil vide : un message, puis des suggestions
 * sous leur propre titre — jamais mêlées aux abonnements.
 */
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type { feed } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

import { MIN_TAP_TARGET } from '@jp/ui';

import { PageVerification } from '../../verification/composants/cadre.js';
import { EtatChargement, EtatErreur, EtatVide } from '../../../composants/etats.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import { LIBELLES_VITRINE, VignetteArticle } from '../../vitrine/index.js';
import type { EtatFil } from '../hooks/useFil.js';
import type { LibellesFil } from '../libelles.js';
import { cleCarte, texteJour, titreCarte } from '../vue.js';

export function EcranFil(props: {
  readonly l: LibellesFil;
  readonly langue: ScreenLanguage;
  readonly etat: EtatFil;
  readonly economie: boolean;
  readonly surActualiser: () => void;
  readonly surArticle: (id: string) => void;
  readonly surBoutique: (slug: string) => void;
  readonly surDirect: (id: string) => void;
  readonly surAbonnements: () => void;
  readonly surRetour: () => void;
}) {
  const { l, etat: e } = props;
  const lv = LIBELLES_VITRINE[props.langue];
  const maintenant = new Date();

  const carte = (c: feed.FeedItem) => (
    <View key={cleCarte(c)} style={[styles.carte, c.type === 'direct' && styles.carteDirect]}>
      <Pressable
        onPress={() =>
          c.type === 'direct' ? props.surDirect(c.direct.id) : props.surBoutique(c.boutique.slug)
        }
        accessibilityRole="button"
        // Le « ● » se voit, il ne se lit pas : le lecteur d'écran a la phrase.
        accessibilityLabel={[
          c.type === 'direct'
            ? `${c.direct.status === 'scheduled' ? l.aVenir : l.enDirect}, ${c.boutique.nom}`
            : null,
          titreCarte(l, c),
          c.type === 'nouveautes' ? texteJour(l, c.jour, maintenant) : null,
        ]
          .filter(Boolean)
          .join(', ')}
        style={styles.entete}
      >
        {c.type === 'direct' ? (
          <Text style={styles.vif}>
            {c.direct.status === 'scheduled' ? l.aVenir : `● ${l.enDirect}`} · {c.boutique.nom}
          </Text>
        ) : null}
        <Text style={styles.titre} numberOfLines={2}>
          {titreCarte(l, c)}
        </Text>
        {c.type === 'nouveautes' ? (
          <Text style={styles.gris}>{texteJour(l, c.jour, maintenant)}</Text>
        ) : null}
      </Pressable>
      {c.type === 'nouveautes' ? (
        <View style={styles.grille}>
          {c.articles.map((t) => (
            <View key={t.id} style={styles.case}>
              <VignetteArticle
                l={lv}
                t={t}
                economie={props.economie}
                surOuvrir={props.surArticle}
              />
            </View>
          ))}
        </View>
      ) : null}
      {c.type === 'promo' ? (
        <View style={styles.case}>
          <VignetteArticle
            l={lv}
            t={c.article}
            economie={props.economie}
            surOuvrir={props.surArticle}
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <PageVerification
      titre={l.titre}
      horsLigne={e.etat === 'horsLigne'}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      <Pressable
        onPress={props.surAbonnements}
        accessibilityRole="link"
        accessibilityLabel={l.mesAbonnements}
        style={styles.lienHaut}
      >
        <Text style={styles.lien}>{l.mesAbonnements} ›</Text>
      </Pressable>
      {e.etat === 'chargement' ? <EtatChargement texte={l.chargement} /> : null}
      {e.etat === 'erreur' || e.etat === 'horsLigne' ? (
        <EtatErreur
          texte={e.etat === 'erreur' ? l.erreur : l.horsLigne}
          horsLigne={e.etat === 'horsLigne'}
          reessayer={l.reessayer}
          surReessayer={props.surActualiser}
        />
      ) : null}
      {e.etat === 'pret' ? (
        <FlatList
          scrollEnabled={false}
          data={e.fil.elements}
          keyExtractor={cleCarte}
          renderItem={({ item }) => carte(item)}
          ListEmptyComponent={<EtatVide titre={l.vide} aide={l.videAide} />}
        />
      ) : null}
      {e.etat === 'pret' && e.fil.suggestions.length > 0 ? (
        <View style={styles.suggestions}>
          <Text style={styles.titre} accessibilityRole="header">
            {l.suggestions}
          </Text>
          <Text style={styles.gris}>{l.suggestionsAide}</Text>
          <View style={styles.grille}>
            {e.fil.suggestions.map((t) => (
              <View key={t.id} style={styles.case}>
                <VignetteArticle
                  l={lv}
                  t={t}
                  economie={props.economie}
                  surOuvrir={props.surArticle}
                  boutique={t.boutique.nom}
                />
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  lienHaut: { minHeight: MIN_TAP_TARGET, justifyContent: 'center', alignSelf: 'flex-end' },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
  carte: {
    marginBottom: ESPACE.m,
    padding: ESPACE.s,
    gap: ESPACE.s,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  carteDirect: { borderColor: PALETTE.danger, borderWidth: 1.5 },
  entete: { gap: 2, minHeight: MIN_TAP_TARGET, justifyContent: 'center' },
  vif: { fontSize: 13, fontWeight: '700', color: PALETTE.danger },
  titre: { fontSize: 16, fontWeight: '700', color: PALETTE.texte },
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  grille: { flexDirection: 'row', flexWrap: 'wrap' },
  case: { width: '50%' },
  suggestions: { gap: ESPACE.s, marginTop: ESPACE.l },
});
