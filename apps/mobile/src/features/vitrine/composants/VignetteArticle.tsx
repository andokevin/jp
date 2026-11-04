/**
 * F1.11 — une vignette de la grille (design §1) : image carrée `list`
 * (`thumb` en économie de données), nom sur deux lignes, prix. Épuisé :
 * atténuée, pastille « Épuisé » — elle reste dans la grille (R-A3).
 *
 * Lot B — réutilisée par la découverte, avec le nom de la boutique sous le
 * prix (`boutique`) : hors de sa vitrine, on doit savoir chez qui on achète.
 */
import { memo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { storefront } from '@jp/contracts';

import { PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesVitrine } from '../libelles.js';
import { prixLu } from '../vue.js';
import { PrixArticle } from './PrixArticle.js';

export const VignetteArticle = memo(function VignetteArticle(props: {
  readonly l: LibellesVitrine;
  readonly t: storefront.StorefrontTile;
  readonly economie: boolean;
  readonly surOuvrir: (id: string) => void;
  readonly boutique?: string;
}) {
  const { l, t } = props;
  // V2-2 (F1.9) — le prix lu dit aussi la remise.
  const prix = prixLu(l, t.priceAriary, t.promo);
  return (
    <Pressable
      onPress={() => props.surOuvrir(t.id)}
      accessibilityRole="button"
      accessibilityLabel={[
        t.name,
        prix,
        props.boutique ?? null,
        t.soldOut ? l.epuise : null,
        t.measured ? l.mesure : null,
      ]
        .filter(Boolean)
        .join(', ')}
      style={styles.vignette}
    >
      <View>
        {t.cover ? (
          <Image
            source={{ uri: props.economie ? t.cover.thumb : t.cover.list }}
            style={[styles.image, t.soldOut && styles.attenuee]}
          />
        ) : (
          <View style={[styles.image, styles.sansImage]} />
        )}
        {t.soldOut ? (
          <View style={styles.pastille}>
            <Text style={styles.pastilleTexte}>{l.epuise}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.nom} numberOfLines={2}>
        {t.name}
      </Text>
      <PrixArticle l={l} prix={t.priceAriary} promo={t.promo} />
      {props.boutique ? (
        <Text style={styles.boutique} numberOfLines={1}>
          {props.boutique}
        </Text>
      ) : null}
      {t.measured ? <Text style={styles.puce}>{l.mesure}</Text> : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  vignette: { flex: 1, gap: 4, padding: 6, minHeight: 48 },
  image: { width: '100%', aspectRatio: 1, borderRadius: RAYONS.carte },
  attenuee: { opacity: 0.6 },
  sansImage: { backgroundColor: PALETTE.fondBandeau },
  pastille: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RAYONS.pilule,
    backgroundColor: PALETTE.danger,
  },
  pastilleTexte: { fontSize: 12, fontWeight: '700', color: PALETTE.texteInverse },
  nom: { fontSize: 15, color: PALETTE.texte },
  boutique: { fontSize: 13, color: PALETTE.texteSecondaire },
  puce: {
    alignSelf: 'flex-start',
    fontSize: 12,
    color: PALETTE.texte,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RAYONS.pilule,
    backgroundColor: PALETTE.fondBandeau,
  },
});
