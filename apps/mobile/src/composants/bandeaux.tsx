/**
 * Les bandeaux — F0.2
 *
 * Trois bandeaux, trois tons, et **aucun n'est rouge** hors du champ fautif.
 * C'est la règle de séparation chromatique du système : le rouge d'alerte est
 * réservé à l'action destructive et à l'erreur de saisie. Une session fermée
 * par sécurité, une liste affichée depuis le cache, trois appareils
 * déconnectés — rien de tout cela n'est une faute de l'utilisatrice, et rien
 * de tout cela ne doit être annoncé comme telle.
 *
 * Chacun porte une ICÔNE en plus de sa couleur *(R-Z1)* : sur un écran
 * d'entrée de gamme en plein soleil, un vert et un gris se ressemblent.
 */
import { StyleSheet, Text, View } from 'react-native';

import { IconeBouclier, IconeCoche, IconeSansReseau } from './icones.js';
import { ESPACE, PALETTE, RAYONS } from './theme.js';

/**
 * La bannière verte de succès : « 3 appareils déconnectés ».
 *
 * `accessibilityLiveRegion` : le lecteur d'écran l'annonce sans voler le
 * focus. Sans elle, une personne aveugle n'aurait aucun retour après avoir
 * coupé trois appareils — l'action aurait l'air de n'avoir rien fait.
 */
export function BandeauSucces({ texte }: { readonly texte: string }) {
  return (
    <View style={styles.succes} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <IconeCoche taille={18} couleur={PALETTE.succes} />
      <Text style={styles.texteSucces}>{texte}</Text>
    </View>
  );
}

/** Le bandeau hors ligne au-dessus d'une liste déjà reçue — on montre ce qu'on avait. */
export function BandeauCache({ texte }: { readonly texte: string }) {
  return (
    <View style={styles.neutre} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <IconeSansReseau taille={16} couleur={PALETTE.texte} />
      <Text style={styles.texteNeutre}>{texte}</Text>
    </View>
  );
}

/**
 * L'encart de sécurité de l'écran de connexion — « cette session a été fermée ».
 *
 * **Hauteur FIXE, deux lignes réservées** : il prend la place de la ligne de
 * soutien, et les quatre états de l'écran (vide, chargement, erreur, défaut)
 * doivent se succéder sans qu'un pixel bouge. Un encart qui grandirait
 * décalerait le champ de saisie sous les doigts de quelqu'un qui vise déjà.
 *
 * **Gris neutre, bouclier gris-bleu, jamais rouge** : la personne n'a rien
 * fait de mal, et l'inquiéter au moment où on lui redemande son adresse est le
 * plus sûr moyen de la faire renoncer.
 */
export function EncartSecurite({ texte }: { readonly texte: string }) {
  return (
    <View style={styles.encart}>
      <IconeBouclier taille={18} couleur={PALETTE.texteSecondaire} />
      <Text style={styles.texteEncart} numberOfLines={2}>
        {texte}
      </Text>
    </View>
  );
}

/** La hauteur réservée à l'encart — exportée pour que l'écran la réserve aussi quand il n'y en a pas. */
export const HAUTEUR_ENCART = 56;

const commun = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: ESPACE.s + 2,
  paddingHorizontal: ESPACE.m - 2,
} as const;

const styles = StyleSheet.create({
  succes: {
    ...commun,
    minHeight: 48,
    paddingVertical: 12,
    borderRadius: RAYONS.champ - 4,
    backgroundColor: PALETTE.fondSucces,
  },
  texteSucces: { flex: 1, fontSize: 14, fontWeight: '600', color: PALETTE.succes },

  neutre: {
    ...commun,
    minHeight: 44,
    paddingVertical: 10,
    backgroundColor: PALETTE.fondBandeau,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: PALETTE.bordure,
  },
  texteNeutre: { flex: 1, fontSize: 13, fontWeight: '500', color: PALETTE.texte },

  encart: {
    ...commun,
    // Fixe, pas minimale : c'est toute la promesse d'anti-saut de la maquette.
    height: HAUTEUR_ENCART,
    borderRadius: RAYONS.champ - 4,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    backgroundColor: PALETTE.fondBandeau,
  },
  texteEncart: { flex: 1, fontSize: 13, lineHeight: 18, color: PALETTE.texte },
});
