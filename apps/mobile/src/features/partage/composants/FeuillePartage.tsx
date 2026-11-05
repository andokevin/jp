/**
 * V2-8 (F7.11) — la feuille de partage : d'abord **ce que la personne verra**
 * (photo, titre, ligne), puis WhatsApp, Messenger, Facebook, Autres. La
 * qualité d'un partage, c'est son aperçu : on le montre avant d'envoyer.
 */
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { share } from '@jp/contracts';

import { FeuilleModale } from '../../../composants/dialogue.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { UsePartage } from '../hooks/usePartage.js';
import type { LibellesPartage } from '../libelles.js';

const CANAUX: readonly { readonly canal: share.ShareChannel; readonly couleur: string }[] = [
  // Les couleurs du thème : le nom du canal, écrit, suffit à le reconnaître (R-Z1).
  { canal: 'whatsapp', couleur: PALETTE.succes },
  { canal: 'messenger', couleur: PALETTE.identite },
  { canal: 'facebook', couleur: PALETTE.identite },
  { canal: 'autre', couleur: PALETTE.texte },
];

export function FeuillePartage(props: { readonly l: LibellesPartage; readonly p: UsePartage }) {
  const { l, p } = props;
  const c = p.cible;
  if (!c) return null;
  const titre = p.apercu?.title ?? c.titre;
  const ligne = p.apercu?.description ?? c.sousTitre;
  const image = p.apercu?.image ?? c.image;
  return (
    <FeuilleModale visible surFermeture={p.fermer}>
      <View style={styles.colonne}>
        <Text style={styles.titre} accessibilityRole="header">
          {l.titre}
        </Text>
        <Text style={styles.petit}>{l.apercu}</Text>
        <View style={styles.carte} accessible accessibilityLabel={`${titre}. ${ligne}`}>
          {image ? <Image source={{ uri: image }} style={styles.image} /> : null}
          <View style={styles.textes}>
            <Text style={styles.carteTitre} numberOfLines={2}>
              {titre}
            </Text>
            <Text style={styles.petit} numberOfLines={2}>
              {ligne}
            </Text>
          </View>
        </View>
        {p.horsLigne ? <Text style={styles.petit}>{l.repli}</Text> : null}
        <View style={styles.grille}>
          {CANAUX.map(({ canal, couleur }) => (
            <Pressable
              key={canal}
              onPress={() => void p.partager(canal)}
              accessibilityRole="button"
              style={[styles.bouton, { borderColor: couleur }]}
            >
              <Text style={[styles.boutonTexte, { color: couleur }]}>{l[canal]}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </FeuilleModale>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: ESPACE.m, paddingBottom: ESPACE.m },
  titre: { fontSize: 20, fontWeight: '700', color: PALETTE.texte },
  petit: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
  carte: {
    flexDirection: 'row',
    gap: ESPACE.s,
    padding: ESPACE.s,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  image: { width: 72, height: 72, borderRadius: RAYONS.carte },
  textes: { flex: 1, gap: 2, justifyContent: 'center' },
  carteTitre: { fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.s },
  bouton: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1.5,
  },
  boutonTexte: { fontSize: 15, fontWeight: '700' },
});
