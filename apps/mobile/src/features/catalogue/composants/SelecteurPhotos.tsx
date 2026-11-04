/**
 * La rangée de photos de la fiche — F1.1, design §2
 *
 * Une case carrée par photo, dans l'ordre de la fiche ; la première est
 * « Principale ». Quatre états (envoi, envoyée, échouée, ajout). Un appui sur
 * une photo échouée la renvoie, SEULE, sous sa clé ; un appui long sur une
 * photo envoyée propose « Mettre en premier » et « Retirer ».
 */
import {
  ActionSheetIOS,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { article } from '@jp/contracts';

import { IconeRafraichir } from '../../../composants/icones.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { PhotoEnFile } from '../file-photos.js';
import type { LibellesArticle } from '../libelles.js';

const COTE = 88;

export function SelecteurPhotos({
  l,
  file,
  actif,
  surAjouter,
  surRenvoyer,
  surRetirer,
  surPremiere,
  max = article.PHOTOS_MAX,
  lot = false,
}: {
  readonly l: LibellesArticle;
  readonly file: readonly PhotoEnFile[];
  readonly actif: boolean;
  readonly surAjouter: () => void;
  readonly surRenvoyer: (cle: string) => void;
  readonly surRetirer: (cle: string) => void;
  readonly surPremiere: (cle: string) => void;
  /** V2-2 (F1.3) — le plafond de la rangée ; huit pour une fiche. */
  readonly max?: number;
  /** V2-2 (F1.3) — une photo par article : pas de « Principale ». */
  readonly lot?: boolean;
}) {
  const menu = (cle: string) => {
    const choix = [l.mettreEnPremier, l.retirer];
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: [...choix, l.annuler], cancelButtonIndex: 2, destructiveButtonIndex: 1 },
        (i) => (i === 0 ? surPremiere(cle) : i === 1 ? surRetirer(cle) : undefined),
      );
    } else {
      Alert.alert(l.photos, undefined, [
        { text: l.mettreEnPremier, onPress: () => surPremiere(cle) },
        { text: l.retirer, style: 'destructive', onPress: () => surRetirer(cle) },
        { text: l.annuler, style: 'cancel' },
      ]);
    }
  };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.rangee}
    >
      {file.map((p, i) => (
        <Pressable
          key={p.cle}
          disabled={!actif}
          onPress={() => (p.etat === 'echec' ? surRenvoyer(p.cle) : undefined)}
          onLongPress={() => (p.etat === 'envoyee' ? menu(p.cle) : undefined)}
          accessibilityRole="button"
          accessibilityLabel={
            p.etat === 'echec'
              ? l.renvoyer
              : i === 0 && !lot
                ? `${l.photos} 1, ${l.principale}`
                : `${l.photos} ${i + 1}`
          }
          style={styles.case}
        >
          <Image
            source={{ uri: p.apercu }}
            style={[styles.image, p.etat !== 'envoyee' && styles.voile]}
          />
          {p.etat === 'echec' ? (
            <View style={styles.centre}>
              <IconeRafraichir taille={28} couleur={PALETTE.texte} />
            </View>
          ) : null}
          {p.etat === 'envoi' || p.etat === 'attente' ? <View style={styles.anneau} /> : null}
          {i === 0 && !lot && p.etat === 'envoyee' ? (
            <Text style={styles.principale}>{l.principale}</Text>
          ) : null}
        </Pressable>
      ))}
      {file.length < max ? (
        <Pressable
          onPress={surAjouter}
          disabled={!actif}
          accessibilityRole="button"
          accessibilityLabel={l.ajouterPhoto}
          style={[styles.case, styles.ajout]}
        >
          <Text style={styles.plus}>+</Text>
          <Text style={styles.ajoutTexte}>{l.ajouterPhoto}</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  rangee: { gap: ESPACE.s, paddingVertical: 2 },
  case: { width: COTE, height: COTE, borderRadius: RAYONS.case, overflow: 'hidden' },
  image: { width: COTE, height: COTE },
  voile: { opacity: 0.4 },
  centre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  anneau: {
    position: 'absolute',
    top: COTE / 2 - 14,
    left: COTE / 2 - 14,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 3,
    borderColor: PALETTE.texte,
    borderTopColor: 'transparent',
  },
  principale: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingVertical: 2,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: PALETTE.texteInverse,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  ajout: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: PALETTE.texteSecondaire,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plus: { fontSize: 28, color: PALETTE.texteSecondaire, lineHeight: 30 },
  ajoutTexte: { fontSize: 12, color: PALETTE.texteSecondaire },
});
