/**
 * F1.11 — la vitrine publique (design §1 à §4). Une seule liste qui défile :
 * l'en-tête et les onglets en tête de liste, puis la grille (deux colonnes)
 * ou le contenu de l'onglet choisi.
 *
 * Cycle de vie :
 *   1. montage → `useVitrine` lit l'en-tête et la première page ;
 *   2. fin de défilement dans « Articles » → `suite()` ajoute la page suivante ;
 *   3. appui sur un autre onglet → son `useOnglet` charge sa première page,
 *      une seule fois ; revenir dessus ne recharge pas ;
 *   4. appui sur une vignette → la fiche est POUSSÉE : la vitrine reste
 *      montée, onglet et défilement sont intacts au retour.
 */
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { FlatList, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { storefront } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

import { EtatErreur } from '../../../composants/etats.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { ClientVitrine } from '../api.js';
import {
  APropos,
  EtatLecture,
  ListeAvis,
  ListeDirects,
  PiedSuite,
} from '../composants/ContenusOnglets.js';
import { EnteteBoutique } from '../composants/EnteteBoutique.js';
import { Rendezvous } from '../composants/Rendezvous.js';
import { OngletsVitrine } from '../composants/OngletsVitrine.js';
import { VignetteArticle } from '../composants/VignetteArticle.js';
import { useOnglet, useVitrine } from '../hooks/useVitrine.js';
import { dateCourte, libelleOffre, LIBELLES_PROMOTION } from '../../promotion/index.js';
import type { LibellesVitrine } from '../libelles.js';
import { lienVitrine, type Onglet } from '../vue.js';

export function EcranVitrine(props: {
  readonly l: LibellesVitrine;
  readonly langue: ScreenLanguage;
  readonly client: ClientVitrine;
  readonly refBoutique: string;
  readonly economie: boolean;
  readonly surOuvrirArticle: (id: string) => void;
  /** V2-8 (F7.11) — partager la vitrine par la feuille de partage. */
  readonly surPartager?: (h: storefront.StorefrontHeader) => void;
  /** V2-4a — ouvrir un direct de la boutique. */
  readonly surOuvrirDirect?: (id: string) => void;
  readonly surRetour: () => void;
  /** V2-3 (F7.1) — le bouton « Suivre » (il lit la session à part : la vitrine est publique). */
  readonly suivre?: (nomBoutique: string) => ReactNode;
  /** V2-3 — le compteur d'abonnées à jour d'un appui. */
  readonly abonnes?: number | null;
  /** V2-11 (F7.19) — « Vous êtes cliente Or » (il lit la session à part). */
  readonly palier?: (nomBoutique: string) => ReactNode;
}) {
  const { l, client, refBoutique: ref } = props;
  const lp = LIBELLES_PROMOTION[props.langue];
  const v = useVitrine(client, ref);
  const [onglet, setOnglet] = useState<Onglet>('articles');
  const liste = useRef<FlatList<storefront.StorefrontTile>>(null);
  const positionGrille = useRef(0);
  const aReplacer = useRef(false);
  const choisir = useCallback((o: Onglet) => {
    if (o === 'articles') aReplacer.current = true;
    setOnglet(o);
  }, []);

  const chargerAvis = useCallback((c?: string) => client.avis(ref, c), [client, ref]);
  const avis = useOnglet(onglet === 'avis', chargerAvis);
  // Les directs : une page « passés » ; « à venir » arrive avec chaque page.
  const [directs, setDirects] = useState<storefront.StorefrontLives | null>(null);
  const chargerDirects = useCallback(
    async (c?: string) => {
      const d = await client.directs(ref, c);
      if (!c) setDirects(d);
      return d.past;
    },
    [client, ref],
  );
  const passes = useOnglet(onglet === 'directs', chargerDirects);

  const { surPartager } = props;
  const partager = useCallback(() => {
    if (v.lecture.etat !== 'pret') return;
    // V2-8 (F7.11) — la feuille de partage (lien court, aperçu) si l'écran la fournit.
    if (surPartager) {
      surPartager(v.lecture.donnee);
      return;
    }
    const b = v.lecture.donnee.boutique;
    void Share.share({ message: `${b.nom} — ${lienVitrine(b.slug)}` });
  }, [v.lecture, surPartager]);

  if (v.lecture.etat !== 'pret') {
    return (
      <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
        <Retour l={l} surRetour={props.surRetour} />
        {v.lecture.etat === 'chargement' ? (
          <View
            style={styles.squelettes}
            accessible
            accessibilityLabel={l.chargement}
            accessibilityState={{ busy: true }}
          >
            <View style={[styles.squelette, { height: 120 }]} />
            <View style={styles.grilleSquelette}>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <View key={i} style={[styles.squelette, styles.tuileSquelette]} />
              ))}
            </View>
          </View>
        ) : v.lecture.etat === 'introuvable' ? (
          <View style={styles.centre}>
            <Text style={styles.titre}>{l.introuvableBoutique}</Text>
          </View>
        ) : (
          <View style={styles.squelettes}>
            <EtatErreur
              texte={v.lecture.etat === 'horsLigne' ? l.pasDeConnexion : l.erreur}
              horsLigne={v.lecture.etat === 'horsLigne'}
              reessayer={l.reessayer}
              surReessayer={v.recharger}
            />
          </View>
        )}
      </SafeAreaView>
    );
  }

  const h = v.lecture.donnee;
  const tete = (
    <View>
      {v.lecture.perimee ? (
        <View style={styles.perime} accessibilityRole="alert">
          <Text style={styles.perimeTexte}>{l.horsLigne}</Text>
        </View>
      ) : null}
      <EnteteBoutique
        l={l}
        langue={props.langue}
        h={h}
        surPartager={partager}
        {...(props.suivre ? { suivre: props.suivre(h.boutique.nom) } : {})}
        {...(props.abonnes !== undefined ? { abonnes: props.abonnes } : {})}
      />
      {/* F1.19 (RC-1, RC-2) — entre l'en-tête et les onglets : la grille reste entière. */}
      <Rendezvous l={l} live={h.live} />
      {props.palier ? props.palier(h.boutique.nom) : null}
      {/* V2-10 (F7.22) — « −20 % sur toute la boutique, jusqu'au 12 déc. » */}
      {v.promotions.length > 0 ? (
        <View style={styles.promotions} accessibilityRole="summary">
          {v.promotions.map((p, i) => (
            <Text key={i} style={styles.promotion}>
              {libelleOffre(lp, p)}
              {p.type === 'free_shipping' ? '' : ` · ${lp.perimetres[p.scope]}`}
              {` · ${lp.jusquau(dateCourte(lp, p.endsAt))}`}
            </Text>
          ))}
        </View>
      ) : null}
      <OngletsVitrine l={l} actif={onglet} surChoisir={choisir} />
    </View>
  );

  const pied =
    onglet === 'articles' ? (
      v.tuiles.length === 0 && !v.aUneSuite ? (
        // F1.19 (RC-3) — jamais une page blanche : le prochain direct est déjà
        // en carte au-dessus ; sans lui, le partage de la boutique.
        <View style={styles.centre}>
          <Text style={styles.titre}>{l.videArticles}</Text>
          <Text style={styles.gris}>
            {l.videArticlesCorps.replace('{boutique}', h.boutique.nom)}
          </Text>
          {h.live.next || h.live.now ? null : (
            <>
              <Text style={styles.gris}>{l.revenezBientot}</Text>
              <Pressable onPress={partager} accessibilityRole="button" style={styles.bouton}>
                <Text style={styles.boutonTexte}>{l.partagerBoutique}</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : (
        // F1.11 (revue, oublié à l'intégration) — la page suivante en cours,
        // ou son échec et « Réessayer ».
        <PiedSuite l={l} enCours={v.enSuite} echec={v.erreurSuite} surReessayer={v.suite} />
      )
    ) : onglet === 'avis' ? (
      <EtatLecture
        l={l}
        lecture={avis.lecture}
        vide={(d) => d.length === 0}
        texteVide={l.videAvis}
        surReessayer={avis.recharger}
      >
        {(d) => (
          <>
            <ListeAvis l={l} avis={d} />
            <PiedSuite l={l} enCours={false} echec={avis.erreurSuite} surReessayer={avis.suite} />
          </>
        )}
      </EtatLecture>
    ) : onglet === 'directs' ? (
      <EtatLecture
        l={l}
        lecture={passes.lecture}
        vide={(d) => d.length === 0 && (directs?.upcoming.length ?? 0) === 0}
        texteVide={l.videDirects}
        surReessayer={passes.recharger}
      >
        {(d) =>
          directs ? (
            <>
              <ListeDirects
                l={l}
                d={{ upcoming: directs.upcoming, past: { elements: [...d], curseurSuivant: null } }}
                {...(props.surOuvrirDirect ? { surOuvrir: props.surOuvrirDirect } : {})}
              />
              <PiedSuite
                l={l}
                enCours={false}
                echec={passes.erreurSuite}
                surReessayer={passes.suite}
              />
            </>
          ) : null
        }
      </EtatLecture>
    ) : (
      <APropos l={l} h={h} />
    );

  // Revue — une table exhaustive : « À propos » n'a pas de suite, et un
  // onglet ajouté sans sa ligne ne compile pas.
  const FIN: Record<Onglet, (() => void) | undefined> = {
    articles: v.suite,
    avis: avis.suite,
    directs: passes.suite,
    apropos: undefined,
  };

  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      <Retour l={l} surRetour={props.surRetour} />
      <FlatList
        // Deux colonnes pour la grille, une pour le reste : FlatList exige
        // une clé différente quand `numColumns` change.
        key={onglet === 'articles' ? 'grille' : 'liste'}
        data={onglet === 'articles' ? v.tuiles : []}
        numColumns={onglet === 'articles' ? 2 : 1}
        keyExtractor={(t) => t.id}
        renderItem={({ item }) => (
          <VignetteArticle
            l={l}
            t={item}
            economie={props.economie}
            surOuvrir={props.surOuvrirArticle}
          />
        )}
        ListHeaderComponent={tete}
        ListFooterComponent={pied}
        onEndReached={FIN[onglet]}
        // Revue — la position de la grille gardée d'un onglet à l'autre :
        // la liste est remontée (clé), on la replace une fois son contenu posé.
        ref={liste}
        onScroll={(e) => {
          if (onglet === 'articles') positionGrille.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={200}
        onContentSizeChange={() => {
          if (onglet === 'articles' && aReplacer.current) {
            aReplacer.current = false;
            liste.current?.scrollToOffset({ offset: positionGrille.current, animated: false });
          }
        }}
        onEndReachedThreshold={0.5}
        contentContainerStyle={styles.contenu}
        // C1 — une grille recyclée : peu de vignettes montées à la fois.
        initialNumToRender={6}
        windowSize={5}
        removeClippedSubviews
      />
    </SafeAreaView>
  );
}

function Retour(props: { readonly l: LibellesVitrine; readonly surRetour: () => void }) {
  return (
    <Pressable
      onPress={props.surRetour}
      accessibilityRole="button"
      accessibilityLabel={props.l.retour}
      style={styles.retour}
    >
      <Text style={styles.retourTexte}>‹</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  promotions: {
    marginHorizontal: ESPACE.m,
    marginBottom: ESPACE.s,
    padding: ESPACE.s,
    gap: 2,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  promotion: { fontSize: 15, fontWeight: '700', color: PALETTE.action },
  page: { flex: 1, backgroundColor: PALETTE.fond },
  contenu: { paddingBottom: 24 },
  retour: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  retourTexte: { fontSize: 28, color: PALETTE.texte },
  centre: { alignItems: 'center', gap: 8, padding: 32 },
  titre: { fontSize: 17, fontWeight: '700', color: PALETTE.texte, textAlign: 'center' },
  gris: { fontSize: 15, color: PALETTE.texteSecondaire, textAlign: 'center' },
  bouton: { minHeight: 48, paddingHorizontal: 24, justifyContent: 'center' },
  boutonTexte: { fontSize: 16, color: PALETTE.texte, textDecorationLine: 'underline' },
  perime: { padding: 12, backgroundColor: PALETTE.fondBandeau },
  perimeTexte: { fontSize: 14, color: PALETTE.texte },
  squelettes: { gap: 16, padding: 16 },
  squelette: { borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  grilleSquelette: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tuileSquelette: { width: '47%', aspectRatio: 1 },
});
