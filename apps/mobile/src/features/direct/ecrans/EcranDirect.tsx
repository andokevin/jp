/**
 * V2-4a — l'écran du direct, côté acheteuse (F2.4, F2.6, F2.10)
 *
 * De haut en bas : la boutique et l'état, la place de la vidéo (factice :
 * une phrase claire plutôt qu'un écran noir), **l'article à l'écran** avec
 * « Je prends », les autres articles de la soirée, le chat. Tout est relu
 * toutes les 3 s ; une coupure affiche un bandeau, l'écran reste.
 */
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { live } from '@jp/contracts';

import { MIN_TAP_TARGET } from '@jp/ui';

import { EtatChargement, EtatErreur, ESPACE, PALETTE, RAYONS } from '../../../composants/index.js';
import { BoutonPrincipal } from '../../../composants/champs.js';
import { LIBELLES_VITRINE, PrixArticle } from '../../vitrine/index.js';
import type { ScreenLanguage } from '@jp/identite';
import { ChatDirect } from '../composants/ChatDirect.js';
import { PastilleDirect } from '../composants/PastilleDirect.js';
import type { UseDirectPublic } from '../hooks/useDirectPublic.js';
import type { LibellesDirect } from '../libelles.js';

export function EcranDirect(props: {
  readonly l: LibellesDirect;
  readonly langue: ScreenLanguage;
  readonly direct: UseDirectPublic;
  readonly economie: boolean;
  readonly surJePrends: (a: live.LiveOnscreenArticle) => void;
  readonly surArticle: (id: string) => void;
  readonly surBoutique: (slug: string) => void;
  readonly surRetour: () => void;
  /** V2-8 (F7.11) — partager le direct (WhatsApp, Facebook…). */
  readonly partage?: { readonly libelle: string; readonly surAppui: (d: live.LivePublic) => void };
}) {
  const { l } = props;
  const lv = LIBELLES_VITRINE[props.langue];
  const e = props.direct.etat;

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <View style={styles.barre}>
        <Pressable
          onPress={props.surRetour}
          accessibilityRole="button"
          accessibilityLabel={lv.retour}
          // Revue UX V2 — la même cible de 48 × 48 que la vitrine et la fiche.
          style={styles.retourCible}
        >
          <Text style={styles.retour}>‹</Text>
        </Pressable>
        {e.etat === 'pret' ? <PastilleDirect l={l} statut={e.direct.status} /> : null}
        {e.etat === 'pret' && props.partage ? (
          <Pressable
            onPress={() => e.etat === 'pret' && props.partage?.surAppui(e.direct)}
            accessibilityRole="button"
            style={styles.retourCible}
          >
            <Text style={styles.partageTexte}>{props.partage.libelle}</Text>
          </Pressable>
        ) : null}
      </View>
      {e.etat === 'chargement' ? (
        <View style={styles.etat}>
          <EtatChargement texte={l.chargement} />
        </View>
      ) : null}
      {e.etat === 'erreur' || e.etat === 'horsLigne' ? (
        <View style={styles.etat}>
          <EtatErreur
            texte={e.etat === 'erreur' ? l.erreur : l.horsLigne}
            horsLigne={e.etat === 'horsLigne'}
            reessayer={l.reessayer}
            surReessayer={props.direct.relire}
          />
        </View>
      ) : null}
      {e.etat === 'pret' ? (
        <ScrollView contentContainerStyle={styles.defilement} keyboardShouldPersistTaps="handled">
          {e.horsLigne ? (
            <Text style={styles.bandeau} accessibilityRole="alert">
              {l.horsLigne}
            </Text>
          ) : null}
          <Text style={styles.titre} accessibilityRole="header">
            {e.direct.title}
          </Text>
          <Pressable
            onPress={() => props.surBoutique(e.direct.boutique.slug)}
            accessibilityRole="link"
            accessibilityLabel={lv.voirBoutique.replace('{boutique}', e.direct.boutique.nom)}
            style={styles.lienBoutique}
          >
            <Text style={styles.boutique}>{e.direct.boutique.nom} ›</Text>
          </Pressable>

          <View style={styles.video}>
            <Text style={styles.videoTexte}>
              {e.direct.status === 'scheduled'
                ? l.aVenir
                : e.direct.status === 'ended'
                  ? l.termine
                  : l.videoBientot}
            </Text>
          </View>

          {e.direct.onscreen ? (
            <View style={styles.carte}>
              <Text style={styles.petitTitre}>{l.aLecran}</Text>
              <View style={styles.rangee}>
                {e.direct.onscreen.photo ? (
                  <Image
                    source={{
                      uri: props.economie
                        ? e.direct.onscreen.photo.thumb
                        : e.direct.onscreen.photo.list,
                    }}
                    style={styles.photo}
                    accessibilityIgnoresInvertColors
                  />
                ) : null}
                <View style={styles.textes}>
                  <Text style={styles.nom} numberOfLines={2}>
                    {e.direct.onscreen.name}
                  </Text>
                  <PrixArticle
                    l={lv}
                    prix={e.direct.onscreen.priceAriary}
                    promo={e.direct.onscreen.promo}
                    grand
                  />
                </View>
              </View>
              <BoutonPrincipal
                libelle={e.direct.onscreen.soldOut ? l.epuise : l.jePrends}
                libelleAttente={l.jePrends}
                enCours={false}
                actif={!e.direct.onscreen.soldOut && e.direct.status !== 'ended'}
                surAppui={() => e.direct.onscreen && props.surJePrends(e.direct.onscreen)}
              />
            </View>
          ) : e.direct.status === 'ongoing' || e.direct.status === 'paused' ? (
            <Text style={styles.gris}>{l.rienALecran}</Text>
          ) : null}

          {e.direct.articles.length > 0 ? (
            <View style={styles.bloc}>
              <Text style={styles.petitTitre}>{l.aussiCeSoir}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {e.direct.articles.map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() => props.surArticle(a.id)}
                    accessibilityRole="button"
                    accessibilityLabel={a.soldOut ? `${a.name}, ${l.epuise}` : a.name}
                    style={styles.vignette}
                  >
                    {a.thumb ? (
                      <Image
                        source={{ uri: a.thumb }}
                        style={[styles.mini, a.soldOut && styles.attenue]}
                      />
                    ) : (
                      <View style={[styles.mini, styles.sansImage]} />
                    )}
                    <Text style={styles.miniNom} numberOfLines={1}>
                      {a.name}
                    </Text>
                    {/* R-Z1 — l'image pâlie ne suffit pas : le mot le dit aussi. */}
                    {a.soldOut ? <Text style={styles.miniEpuise}>{l.epuise}</Text> : null}
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          <ChatDirect
            l={l}
            messages={props.direct.messages}
            boutique={e.direct.boutique.nom}
            peutEcrire={
              props.direct.connecte &&
              (e.direct.status === 'ongoing' || e.direct.status === 'paused')
            }
            envoi={props.direct.envoi}
            refus={props.direct.refus}
            surEnvoyer={props.direct.ecrire}
          />
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  partageTexte: { fontSize: 15, fontWeight: '700', color: PALETTE.action },
  page: { flex: 1, backgroundColor: PALETTE.fond },
  barre: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: ESPACE.m,
    minHeight: 48,
  },
  retourCible: {
    width: MIN_TAP_TARGET,
    height: MIN_TAP_TARGET,
    marginLeft: -ESPACE.s,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retour: { fontSize: 30, color: PALETTE.texte },
  defilement: { padding: ESPACE.m, gap: ESPACE.m, paddingBottom: ESPACE.xl },
  etat: { padding: ESPACE.m },
  bandeau: {
    padding: ESPACE.s,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
    color: PALETTE.texte,
  },
  titre: { fontSize: 22, fontWeight: '700', color: PALETTE.texte },
  // 48 dp de cible : le nom seul en faisait 20.
  lienBoutique: { minHeight: MIN_TAP_TARGET, justifyContent: 'center', alignSelf: 'flex-start' },
  boutique: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
  video: {
    aspectRatio: 16 / 9,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.texte,
    alignItems: 'center',
    justifyContent: 'center',
    padding: ESPACE.m,
  },
  videoTexte: { color: PALETTE.texteInverse, textAlign: 'center', fontSize: 15 },
  carte: {
    gap: ESPACE.s,
    padding: ESPACE.m,
    borderRadius: RAYONS.carte,
    borderWidth: 1.5,
    borderColor: PALETTE.action,
  },
  petitTitre: { fontSize: 13, fontWeight: '700', color: PALETTE.texteSecondaire },
  rangee: { flexDirection: 'row', gap: ESPACE.m, alignItems: 'center' },
  photo: { width: 96, height: 96, borderRadius: RAYONS.carte },
  textes: { flex: 1, gap: 4 },
  nom: { fontSize: 17, fontWeight: '700', color: PALETTE.texte },
  bloc: { gap: ESPACE.s },
  vignette: { width: 88, marginRight: ESPACE.s, gap: 4 },
  mini: { width: 88, height: 88, borderRadius: RAYONS.carte },
  attenue: { opacity: 0.5 },
  sansImage: { backgroundColor: PALETTE.fondBandeau },
  miniNom: { fontSize: 13, color: PALETTE.texte },
  miniEpuise: { fontSize: 12, fontWeight: '700', color: PALETTE.texteSecondaire },
  gris: { fontSize: 14, color: PALETTE.texteSecondaire },
});
