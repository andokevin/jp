/**
 * Lot B — la découverte, posée sous « Découvrir » sur l'accueil.
 *
 * De haut en bas : les catégories (puces), les boutiques vérifiées (cartes qui
 * défilent de côté), les nouveautés (grille de deux colonnes, « Voir plus »).
 * Chaque état a sa phrase : chargement (des blocs gris, sans saut de mise en
 * page), hors ligne, erreur avec « Réessayer », vide (heuristiques 1 et 9).
 *
 * La grille n'est pas une liste virtualisée : elle vit dans le défilement de
 * l'accueil, et vingt vignettes par page restent légères.
 */
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { discovery } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

import { BadgeVerifie } from '../../../design/BadgeVerifie.js';
import {
  ESPACE,
  HAUTEUR_CONTROLE,
  IconeSansReseau,
  PALETTE,
  RAYONS,
} from '../../../composants/index.js';
import { LIBELLES_VITRINE, VignetteArticle } from '../../vitrine/index.js';
import type { EtatDecouverte } from '../hooks/useDecouverte.js';
import type { LibellesDecouverte } from '../libelles.js';
import { nomCategorie, parDeux } from '../vue.js';

export function FilDecouverte(props: {
  readonly l: LibellesDecouverte;
  readonly langue: ScreenLanguage;
  readonly etat: EtatDecouverte;
  readonly categorie: string | null;
  readonly economie: boolean;
  readonly surCategorie: (id: string | null) => void;
  readonly surBoutique: (slug: string) => void;
  readonly surArticle: (id: string) => void;
  readonly surSuite: () => void;
  readonly surReessayer: () => void;
}) {
  const { l, etat } = props;

  if (etat.etat === 'chargement') return <Squelette />;
  if (etat.etat === 'horsLigne' || etat.etat === 'erreur') {
    return (
      <View style={styles.message} accessibilityLiveRegion="polite">
        {etat.etat === 'horsLigne' ? <IconeSansReseau taille={18} couleur={PALETTE.texte} /> : null}
        <Text style={styles.messageTexte}>
          {etat.etat === 'horsLigne' ? l.horsLigne : l.erreur}
        </Text>
        <Pressable onPress={props.surReessayer} accessibilityRole="button" style={styles.bouton}>
          <Text style={styles.boutonTexte}>{l.reessayer}</Text>
        </Pressable>
      </View>
    );
  }

  const d = etat.donnees;
  const lv = LIBELLES_VITRINE[props.langue];
  return (
    <View style={[styles.fil, etat.enCours && styles.enCours]}>
      {d.categories.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.puces}
        >
          <Puce
            libelle={l.tout}
            choisie={props.categorie === null}
            surAppui={() => props.surCategorie(null)}
          />
          {d.categories.map((c) => (
            <Puce
              key={c.id}
              libelle={nomCategorie(c, props.langue)}
              choisie={props.categorie === c.id}
              surAppui={() => props.surCategorie(c.id)}
            />
          ))}
        </ScrollView>
      ) : null}

      {d.boutiques.length > 0 && props.categorie === null ? (
        <View style={styles.bloc}>
          <Text style={styles.titre} accessibilityRole="header">
            {l.boutiques}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.cartes}
          >
            {d.boutiques.map((b) => (
              <CarteBoutique
                key={b.boutique.id}
                b={b}
                l={l}
                langue={props.langue}
                surAppui={() => props.surBoutique(b.boutique.slug)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.bloc}>
        <Text style={styles.titre} accessibilityRole="header">
          {l.nouveautes}
        </Text>
        {d.nouveautes.elements.length === 0 ? (
          <Text style={styles.vide}>{props.categorie ? l.videCategorie : l.vide}</Text>
        ) : (
          parDeux(d.nouveautes.elements).map(([a, b]) => (
            <View key={a.id} style={styles.ligne}>
              <VignetteArticle
                l={lv}
                t={a}
                economie={props.economie}
                surOuvrir={props.surArticle}
                boutique={a.boutique.nom}
              />
              {b ? (
                <VignetteArticle
                  l={lv}
                  t={b}
                  economie={props.economie}
                  surOuvrir={props.surArticle}
                  boutique={b.boutique.nom}
                />
              ) : (
                <View style={styles.trou} />
              )}
            </View>
          ))
        )}
        {d.nouveautes.curseurSuivant ? (
          <Pressable
            onPress={props.surSuite}
            accessibilityRole="button"
            disabled={etat.suite === 'enCours'}
            style={styles.bouton}
          >
            {etat.suite === 'enCours' ? (
              <ActivityIndicator color={PALETTE.action} />
            ) : (
              <Text style={styles.boutonTexte}>
                {etat.suite === 'erreur' ? l.reessayer : l.voirPlus}
              </Text>
            )}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Puce(props: {
  readonly libelle: string;
  readonly choisie: boolean;
  readonly surAppui: () => void;
}) {
  return (
    <Pressable
      onPress={props.surAppui}
      accessibilityRole="button"
      accessibilityState={{ selected: props.choisie }}
      hitSlop={4}
      style={[styles.puce, props.choisie && styles.puceChoisie]}
    >
      {/* R-Z1 — la puce choisie se reconnaît à sa coche, pas à sa seule couleur. */}
      <Text style={[styles.puceTexte, props.choisie && styles.puceTexteChoisie]}>
        {props.choisie ? `✓ ${props.libelle}` : props.libelle}
      </Text>
    </Pressable>
  );
}

function CarteBoutique(props: {
  readonly b: discovery.DiscoveryShop;
  readonly l: LibellesDecouverte;
  readonly langue: ScreenLanguage;
  readonly surAppui: () => void;
}) {
  const { b, l } = props;
  const compte =
    b.articleCount === 1 ? l.unArticle : l.articles.replace('{n}', String(b.articleCount));
  return (
    <Pressable
      onPress={props.surAppui}
      accessibilityRole="button"
      accessibilityLabel={`${b.boutique.nom}, ${compte}`}
      style={styles.carte}
    >
      <View style={styles.apercus}>
        {[0, 1, 2].map((i) =>
          b.covers[i] ? (
            <Image key={i} source={{ uri: b.covers[i] }} style={styles.apercu} />
          ) : (
            <View key={i} style={[styles.apercu, styles.apercuVide]} />
          ),
        )}
      </View>
      <Text style={styles.carteNom} numberOfLines={1}>
        {b.boutique.nom}
      </Text>
      {b.boutique.verifiee ? <BadgeVerifie taille="small" langue={props.langue} /> : null}
      <Text style={styles.carteCompte}>{compte}</Text>
    </Pressable>
  );
}

/** Le chargement : la forme de ce qui arrive, sans tourniquet ni saut. */
function Squelette() {
  return (
    <View style={styles.fil} accessibilityLabel="…">
      <View style={styles.puces}>
        {[64, 88, 96].map((w) => (
          <View key={w} style={[styles.bloque, { width: w, height: 36, borderRadius: 18 }]} />
        ))}
      </View>
      {[0, 1].map((r) => (
        <View key={r} style={styles.ligne}>
          <View style={[styles.bloque, styles.trouCarre]} />
          <View style={[styles.bloque, styles.trouCarre]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fil: { gap: ESPACE.m },
  enCours: { opacity: 0.6 },
  bloc: { gap: ESPACE.s },
  titre: { fontSize: 17, fontWeight: '700', color: PALETTE.texte },
  puces: { flexDirection: 'row', gap: ESPACE.s, paddingVertical: ESPACE.xs },
  puce: {
    minHeight: 40,
    paddingHorizontal: ESPACE.m,
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1.5,
    borderColor: PALETTE.bordure,
    backgroundColor: PALETTE.fond,
  },
  puceChoisie: { borderColor: PALETTE.action, backgroundColor: PALETTE.action },
  puceTexte: { fontSize: 15, color: PALETTE.texte },
  puceTexteChoisie: { color: PALETTE.texteInverse, fontWeight: '700' },
  cartes: { gap: ESPACE.s },
  carte: {
    width: 200,
    gap: ESPACE.xs,
    padding: ESPACE.s,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    backgroundColor: PALETTE.fond,
  },
  apercus: { flexDirection: 'row', gap: 4 },
  apercu: { flex: 1, aspectRatio: 1, borderRadius: 6 },
  apercuVide: { backgroundColor: PALETTE.fondBandeau },
  carteNom: { fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  carteCompte: { fontSize: 13, color: PALETTE.texteSecondaire },
  ligne: { flexDirection: 'row', marginHorizontal: -6 },
  trou: { flex: 1 },
  trouCarre: { flex: 1, aspectRatio: 1, margin: 6 },
  bloque: { backgroundColor: PALETTE.fondBandeau, borderRadius: RAYONS.carte },
  vide: { fontSize: 15, lineHeight: 22, color: PALETTE.texteSecondaire },
  message: {
    gap: ESPACE.s,
    padding: ESPACE.m,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  messageTexte: { fontSize: 15, lineHeight: 22, color: PALETTE.texte },
  bouton: {
    minHeight: HAUTEUR_CONTROLE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.carte,
    borderWidth: 1.5,
    borderColor: PALETTE.action,
  },
  boutonTexte: { fontSize: 16, fontWeight: '600', color: PALETTE.action },
});
