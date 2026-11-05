/**
 * F1.11 — l'en-tête de la vitrine (design §1) : logo ou initiale, nom,
 * badge (seulement si vérifiée, RB-3), trois colonnes de chiffres, partage ;
 * bandeau neutre si les ventes sont suspendues (RV-2).
 */
import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { storefront } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

import { BadgeVerifie } from '../../../design/BadgeVerifie.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesVitrine } from '../libelles.js';
import { colonnes, initiale } from '../vue.js';

export function EnteteBoutique(props: {
  readonly l: LibellesVitrine;
  readonly langue: ScreenLanguage;
  readonly h: storefront.StorefrontHeader;
  readonly surPartager: () => void;
  /** V2-3 (F7.1) — le bouton « Suivre », posé sous le nom. */
  readonly suivre?: ReactNode;
  /** V2-3 — le compteur à jour d'un appui (optimiste) ; absent : celui de la vitrine. */
  readonly abonnes?: number | null;
}) {
  const { l } = props;
  const h =
    props.abonnes === undefined || props.abonnes === null
      ? props.h
      : { ...props.h, followersCount: props.abonnes };
  const b = h.boutique;
  return (
    <View style={styles.bloc}>
      <View style={styles.ligne}>
        {b.logoUrl ? (
          <Image source={{ uri: b.logoUrl }} style={styles.logo} accessibilityIgnoresInvertColors />
        ) : (
          <View style={[styles.logo, styles.sansLogo]} importantForAccessibility="no">
            <Text style={styles.initiale}>{initiale(b.nom)}</Text>
          </View>
        )}
        <View style={styles.nomBloc}>
          <Text style={styles.nom} accessibilityRole="header" numberOfLines={2}>
            {b.nom}
          </Text>
          {b.verifiee ? (
            <View style={styles.badge}>
              <BadgeVerifie taille="small" langue={props.langue} />
            </View>
          ) : null}
        </View>
        <Pressable
          onPress={props.surPartager}
          accessibilityRole="button"
          accessibilityLabel={l.partager}
          style={styles.partage}
        >
          <Text style={styles.partageIcone}>↗</Text>
        </Pressable>
      </View>
      {props.suivre ? <View style={styles.suivre}>{props.suivre}</View> : null}
      <View style={styles.chiffres}>
        {colonnes(l, h).map((c) => (
          <View key={c.legende} style={styles.colonne} accessible accessibilityLabel={c.lu}>
            <Text style={styles.valeur}>{c.valeur}</Text>
            <Text style={styles.legende} numberOfLines={2}>
              {c.legende}
            </Text>
          </View>
        ))}
      </View>
      {h.salesOpen ? null : (
        <View style={styles.gel} accessibilityRole="alert">
          <Text style={styles.gelTexte}>{l.ventesSuspendues}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: 16, paddingHorizontal: 16, paddingTop: 16 },
  suivre: { flexDirection: 'row' },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 56, height: 56, borderRadius: 28 },
  sansLogo: {
    backgroundColor: PALETTE.fondBandeau,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initiale: { fontSize: 24, fontWeight: '700', color: PALETTE.texte },
  nomBloc: { flex: 1, gap: 4 },
  nom: { fontSize: 20, fontWeight: '700', color: PALETTE.texte },
  badge: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  partage: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  partageIcone: { fontSize: 22, color: PALETTE.texte },
  chiffres: { flexDirection: 'row' },
  colonne: { flex: 1, alignItems: 'center', gap: 2 },
  valeur: { fontSize: 17, fontWeight: '700', color: PALETTE.texte },
  legende: { fontSize: 13, color: PALETTE.texteSecondaire, textAlign: 'center' },
  gel: { padding: 12, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  gelTexte: { fontSize: 15, color: PALETTE.texte },
});
