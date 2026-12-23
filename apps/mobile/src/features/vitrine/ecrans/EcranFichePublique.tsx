/**
 * F1.11 — la fiche publique d'un article (design §3) : photos `detail`,
 * nom, boutique (badge, appui → sa vitrine), prix, variantes — une épuisée
 * est BARRÉE, jamais retirée (R-A3). Masqué : « n'est plus proposé ».
 * « Je prends » arrive avec F1.15.
 */
import { useState, type ReactNode } from 'react';
import { FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { article, type measure, type storefront } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';
import { ariary, formatBare } from '@jp/money';

import { BadgeVerifie } from '../../../design/BadgeVerifie.js';
import { BlocMesures } from '../composants/BlocMesures.js';
import { EtatErreur } from '../../../composants/etats.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import type { Lecture } from '../hooks/useVitrine.js';
import type { LibellesVitrine } from '../libelles.js';
import { PrixArticle } from '../composants/PrixArticle.js';
import { finPromo } from '../vue.js';

export function EcranFichePublique(props: {
  readonly l: LibellesVitrine;
  readonly langue: ScreenLanguage;
  readonly lecture: Lecture<storefront.ArticlePublic>;
  readonly largeur: number;
  /** Revue (C1) — en économie de données, la taille `list` suffit. */
  readonly economie: boolean;
  /** F1.15 (RA-7) — la ligne du délai d'expédition, AVANT le bouton. */
  readonly delai?: (f: storefront.ArticlePublic) => string;
  /** F1.15 — le bas de fiche fixé (« Je prends » ou son motif). */
  readonly pied?: (f: storefront.ArticlePublic) => ReactNode;
  /** V2-6 (F1.20) — la section « Questions », au bas de la fiche. */
  readonly questions?: (f: storefront.ArticlePublic) => ReactNode;
  /** V2-7 (F7.4) — l'appui sur une taille épuisée : « Prévenez-moi ». */
  readonly surVarianteEpuisee?: (v: storefront.PublicVariant) => void;
  /** V2-7 — le texte lu par le lecteur d'écran sur une taille épuisée appuyable. */
  readonly indiceEpuisee?: string;
  /** V2-8 (F7.11) — « Partager » sous le prix. */
  readonly partage?: {
    readonly libelle: string;
    readonly surAppui: (f: storefront.ArticlePublic) => void;
  };
  /** F1.18 (D2) — les mesures du profil de l'acheteuse, pour la comparaison. */
  readonly corps?: measure.MesuresCorps | null;
  readonly surReessayer: () => void;
  readonly surBoutique: (ref: string) => void;
  readonly surRetour: () => void;
}) {
  const { l, lecture } = props;
  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      <Pressable
        onPress={props.surRetour}
        accessibilityRole="button"
        accessibilityLabel={l.retour}
        style={styles.retour}
      >
        <Text style={styles.retourTexte}>‹</Text>
      </Pressable>
      {lecture.etat === 'chargement' ? (
        <View
          style={styles.contenu}
          accessible
          accessibilityLabel={l.chargement}
          accessibilityState={{ busy: true }}
        >
          <View style={[styles.squelette, { width: props.largeur - 32, aspectRatio: 1 }]} />
          <View style={[styles.squelette, { height: 20, width: '60%' }]} />
          <View style={[styles.squelette, { height: 20, width: '30%' }]} />
        </View>
      ) : lecture.etat === 'introuvable' ? (
        <View style={styles.centre}>
          <Text style={styles.titre}>{l.introuvableArticle}</Text>
        </View>
      ) : lecture.etat !== 'pret' ? (
        // Revue UX V2 — la forme commune des échecs de lecture (`composants/etats`).
        <View style={styles.contenu}>
          <EtatErreur
            texte={lecture.etat === 'horsLigne' ? l.pasDeConnexion : l.erreur}
            horsLigne={lecture.etat === 'horsLigne'}
            reessayer={l.reessayer}
            surReessayer={props.surReessayer}
          />
        </View>
      ) : (
        <>
          <Fiche {...props} f={lecture.donnee} perimee={lecture.perimee} />
          {props.pied?.(lecture.donnee)}
        </>
      )}
    </SafeAreaView>
  );
}

function Fiche(props: {
  readonly l: LibellesVitrine;
  readonly langue: ScreenLanguage;
  readonly f: storefront.ArticlePublic;
  readonly perimee: boolean;
  readonly largeur: number;
  readonly economie: boolean;
  readonly delai?: (f: storefront.ArticlePublic) => string;
  readonly corps?: measure.MesuresCorps | null;
  readonly surBoutique: (ref: string) => void;
  readonly questions?: (f: storefront.ArticlePublic) => ReactNode;
  readonly surVarianteEpuisee?: (v: storefront.PublicVariant) => void;
  readonly indiceEpuisee?: string;
  readonly partage?: {
    readonly libelle: string;
    readonly surAppui: (f: storefront.ArticlePublic) => void;
  };
}) {
  const { l, f } = props;
  const [photo, setPhoto] = useState(0);
  // Une seule variante sans taille ni couleur : rien à choisir, rien à montrer.
  const uniques =
    f.variants.length === 1 &&
    article.libelleVariante(f.variants[0]!.size, f.variants[0]!.color) === '—';
  return (
    <ScrollView contentContainerStyle={styles.contenu}>
      {props.perimee ? (
        <View style={styles.bandeau} accessibilityRole="alert">
          <Text style={styles.texte}>{l.horsLigne}</Text>
        </View>
      ) : null}
      <View>
        <FlatList
          horizontal
          pagingEnabled
          data={f.photos}
          keyExtractor={(p) => p.id}
          renderItem={({ item, index }) => (
            <Image
              source={{ uri: props.economie ? item.urls.list : item.urls.detail }}
              style={{ width: props.largeur, aspectRatio: 1 }}
              accessibilityLabel={l.photo
                .replace('{i}', String(index + 1))
                .replace('{n}', String(f.photos.length))}
              accessibilityIgnoresInvertColors
            />
          )}
          onMomentumScrollEnd={(e) =>
            setPhoto(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, props.largeur)))
          }
          showsHorizontalScrollIndicator={false}
          style={styles.photos}
        />
        {f.photos.length > 1 ? (
          <View style={styles.compteur} importantForAccessibility="no-hide-descendants">
            <Text style={styles.compteurTexte}>
              {photo + 1}/{f.photos.length}
            </Text>
          </View>
        ) : null}
      </View>
      {f.listed ? null : (
        <View style={styles.bandeau} accessibilityRole="alert">
          <Text style={styles.texte}>{l.plusPropose}</Text>
        </View>
      )}
      <Text style={styles.titre} accessibilityRole="header">
        {f.name}
      </Text>
      <Pressable
        onPress={() => props.surBoutique(f.boutique.slug)}
        accessibilityRole="link"
        accessibilityLabel={l.voirBoutique.replace('{boutique}', f.boutique.nom)}
        style={styles.boutique}
      >
        <Text style={styles.boutiqueNom}>{f.boutique.nom} ›</Text>
        {f.boutique.verifiee ? <BadgeVerifie taille="small" langue={props.langue} /> : null}
      </Pressable>
      <PrixArticle l={l} prix={f.priceAriary} promo={f.promo} grand />
      {/* V2-12 (F7.24) — SON prix de palier ; sinon l'offre à gagner, grisée. */}
      {f.tierOffer ? (
        <Text style={f.tierOffer.eligible ? styles.prixPalier : styles.prixPalierGris}>
          {(f.tierOffer.eligible ? l.votrePrixPalier : l.prixPalierReserve)
            .replace('{palier}', f.tierOffer.tierName)
            .replace('{prix}', formatBare(ariary(f.tierOffer.priceAriary)))}
        </Text>
      ) : null}
      {f.promo && finPromo(l, f.promo.endsAt) ? (
        <Text style={styles.finPromo}>{finPromo(l, f.promo.endsAt)}</Text>
      ) : null}
      {props.partage ? (
        <Pressable
          onPress={() => props.partage?.surAppui(f)}
          accessibilityRole="button"
          style={styles.partage}
        >
          <Text style={styles.partageTexte}>{props.partage.libelle}</Text>
        </Pressable>
      ) : null}
      {f.listed && !uniques ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitre}>{l.variantes}</Text>
          <View style={styles.variantes}>
            {f.variants.map((v) => {
              const libelle = article.libelleVariante(v.size, v.color);
              // V2-7 (F7.4) — une taille épuisée s'appuie : « Prévenez-moi ».
              if (v.soldOut && props.surVarianteEpuisee) {
                const surAppui = props.surVarianteEpuisee;
                return (
                  <Pressable
                    key={v.id}
                    onPress={() => surAppui(v)}
                    accessibilityRole="button"
                    accessibilityLabel={l.varianteEpuisee.replace('{variante}', libelle)}
                    {...(props.indiceEpuisee ? { accessibilityHint: props.indiceEpuisee } : {})}
                    style={[styles.variante, styles.varianteEpuisee]}
                  >
                    <Text style={[styles.texte, styles.barre]}>🔔 {libelle}</Text>
                  </Pressable>
                );
              }
              return (
                <View
                  key={v.id}
                  style={[styles.variante, v.soldOut && styles.varianteEpuisee]}
                  accessible
                  accessibilityLabel={
                    v.soldOut ? l.varianteEpuisee.replace('{variante}', libelle) : libelle
                  }
                >
                  <Text style={[styles.texte, v.soldOut && styles.barre]}>{libelle}</Text>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
      {f.condition ? (
        <Text style={styles.texte}>{l.etat.replace('{etat}', l.conditions[f.condition])}</Text>
      ) : null}
      {props.delai ? (
        <View style={styles.delai}>
          <Text style={styles.texte}>
            <Text importantForAccessibility="no" accessibilityElementsHidden>
              🚚{' '}
            </Text>
            {props.delai(f)}
          </Text>
        </View>
      ) : null}
      {f.measurements ? (
        <BlocMesures
          l={l}
          mesures={f.measurements}
          corps={props.corps ?? null}
          categoryId={f.categoryId}
        />
      ) : null}
      {[f.brand, f.material].some(Boolean) ? (
        <Text style={styles.gris}>{[f.brand, f.material].filter(Boolean).join(' · ')}</Text>
      ) : null}
      {f.description ? <Text style={styles.texte}>{f.description}</Text> : null}
      {props.questions?.(f)}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  prixPalier: { fontSize: 16, fontWeight: '700', color: PALETTE.action },
  prixPalierGris: { fontSize: 14, color: PALETTE.texteSecondaire },
  partage: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center' },
  partageTexte: { fontSize: 15, fontWeight: '700', color: PALETTE.action },
  page: { flex: 1, backgroundColor: PALETTE.fond },
  retour: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  retourTexte: { fontSize: 28, color: PALETTE.texte },
  contenu: { gap: 12, paddingHorizontal: 16, paddingBottom: 32 },
  photos: { marginHorizontal: -16 },
  delai: { padding: 12, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  compteur: {
    position: 'absolute',
    right: 0,
    bottom: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RAYONS.pilule,
    backgroundColor: PALETTE.fond,
  },
  compteurTexte: { fontSize: 13, fontWeight: '600', color: PALETTE.texte },
  bandeau: { padding: 12, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  titre: { fontSize: 20, fontWeight: '700', color: PALETTE.texte },
  boutique: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  boutiqueNom: { fontSize: 15, color: PALETTE.texte, textDecorationLine: 'underline' },
  // D-22 — une mention de promotion est framboise ; le rouge reste à l'alerte.
  finPromo: { fontSize: 14, fontWeight: '600', color: PALETTE.action },
  section: { gap: 8 },
  sectionTitre: { fontSize: 13, fontWeight: '700', color: PALETTE.texteSecondaire },
  variantes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  variante: {
    minHeight: 48,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: RAYONS.case,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  varianteEpuisee: { backgroundColor: PALETTE.fondBandeau },
  barre: { textDecorationLine: 'line-through', color: PALETTE.texteSecondaire },
  texte: { fontSize: 15, lineHeight: 21, color: PALETTE.texte },
  gris: { fontSize: 14, color: PALETTE.texteSecondaire },
  centre: { alignItems: 'center', gap: 8, padding: 32 },
  squelette: { borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
});
