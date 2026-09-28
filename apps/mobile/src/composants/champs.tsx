/**
 * Les pièces de formulaire — titre, champ, erreur, bouton
 *
 * Chacune porte une règle du design system, et aucune n'en invente :
 *
 *   · le titre occupe une hauteur FIXE de deux lignes, pour que le malgache
 *     et le français aient le même rythme vertical ;
 *   · l'erreur se dit par une BORDURE, une ICÔNE et un texte — jamais par la
 *     couleur seule *(R-Z1)* ;
 *   · le bouton désactivé devient un contour vide avec un cadenas, pas un
 *     aplat grisé : en plein soleil, un gris et un framboise se ressemblent.
 */
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';

import { IconeAlerteCercle, IconeAlerteTriangle, IconeCadenas, IconeHorloge } from './icones.js';
import { CASE, ESPACE, HAUTEUR_CONTROLE, PALETTE, RAYONS, SERIF } from './theme.js';

export function Titre({ texte }: { readonly texte: string }) {
  return (
    <View style={styles.boiteTitre}>
      <Text style={styles.titre} accessibilityRole="header">
        {texte}
      </Text>
    </View>
  );
}

export function Soutien({ children }: { readonly children: React.ReactNode }) {
  return <Text style={styles.soutien}>{children}</Text>;
}

export function Aide({ texte }: { readonly texte: string }) {
  return <Text style={styles.aide}>{texte}</Text>;
}

export function ChampTexte({
  label,
  valeur,
  exemple,
  enErreur,
  surSaisie,
  unite,
  ...reste
}: {
  readonly label: string;
  readonly valeur: string;
  readonly exemple: string;
  readonly enErreur: boolean;
  readonly surSaisie: (valeur: string) => void;
  /** F0.5 — l'unité affichée dans le champ, à droite (« cm »). */
  readonly unite?: string;
} & Pick<
  TextInputProps,
  | 'keyboardType'
  | 'autoCapitalize'
  | 'autoComplete'
  | 'textContentType'
  | 'onSubmitEditing'
  // F0.2 — le champ de mot de passe de l'écran de preuve d'identité. La liste
  // reste une liste BLANCHE : ouvrir `TextInputProps` en entier laisserait
  // passer `editable={false}` ou un `style` local, et la première dérogation
  // est toujours celle qui casse la cohérence des écrans.
  | 'secureTextEntry'
  // F0.5 — les mesures du profil : l'erreur s'affiche au départ du champ,
  // pas pendant la frappe.
  | 'onBlur'
  // F0.3 — le formulaire de récupération enchaîne six champs (« Suivant » sur
  // le clavier) et le code de confirmation est borné à six chiffres.
  | 'returnKeyType'
  | 'maxLength'
>) {
  return (
    <View style={styles.bloc}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.boite, enErreur && styles.boiteFautive]}>
        <TextInput
          {...reste}
          style={styles.saisie}
          value={valeur}
          onChangeText={surSaisie}
          placeholder={exemple}
          placeholderTextColor={PALETTE.texteSecondaire}
          accessibilityLabel={label}
          // Le lecteur d'écran doit dire « incorrect » lui aussi : la bordure
          // rouge et le triangle ne lui parviennent pas.
          accessibilityState={{ disabled: false }}
          aria-invalid={enErreur}
          // « Valider » par défaut (un champ seul) ; un formulaire à plusieurs
          // champs passe « Suivant » (F0.3).
          returnKeyType={reste.returnKeyType ?? 'go'}
        />
        {unite ? <Text style={styles.unite}>{unite}</Text> : null}
        {enErreur ? <IconeAlerteTriangle taille={20} couleur={PALETTE.danger} /> : null}
      </View>
    </View>
  );
}

export function MessageErreur({ texte }: { readonly texte: string }) {
  return (
    <View style={styles.ligneErreur} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <IconeAlerteCercle taille={17} couleur={PALETTE.danger} />
      <Text style={styles.texteErreur}>{texte}</Text>
    </View>
  );
}

/**
 * Le bouton principal — trois apparences pour trois états.
 *
 * `ActivityIndicator` plutôt que l'anneau dessiné de la maquette : c'est le
 * tourniquet du système, il suit les réglages d'accessibilité de l'appareil
 * (animations réduites comprises), qu'une animation maison ignorerait.
 */
export function BoutonPrincipal({
  libelle,
  libelleAttente,
  enCours,
  actif,
  surAppui,
}: {
  readonly libelle: string;
  readonly libelleAttente: string;
  readonly enCours: boolean;
  readonly actif: boolean;
  readonly surAppui: () => void;
}) {
  const eteint = !actif;
  return (
    <Pressable
      onPress={surAppui}
      disabled={eteint}
      accessibilityRole="button"
      accessibilityState={{ disabled: eteint, busy: enCours }}
      style={({ pressed }) => [
        styles.bouton,
        eteint ? styles.boutonEteint : styles.boutonActif,
        pressed && !eteint && styles.boutonPresse,
      ]}
    >
      {eteint ? <IconeCadenas taille={17} couleur={PALETTE.texteSecondaire} /> : null}
      {enCours ? <ActivityIndicator size="small" color={PALETTE.texteInverse} /> : null}
      <Text style={[styles.libelle, eteint ? styles.libelleEteint : styles.libelleActif]}>
        {enCours ? libelleAttente : libelle}
      </Text>
    </Pressable>
  );
}

/** Le renvoi de code : cadenas tant que la minute de débit court *(R-C7)*. */
export function LienRenvoi({
  texte,
  ouvert,
  surAppui,
}: {
  readonly texte: string;
  readonly ouvert: boolean;
  readonly surAppui: () => void;
}) {
  return (
    <Pressable
      onPress={surAppui}
      disabled={!ouvert}
      accessibilityRole="button"
      accessibilityState={{ disabled: !ouvert }}
      style={styles.renvoi}
    >
      {ouvert ? null : <IconeCadenas taille={15} couleur={PALETTE.texteSecondaire} />}
      <Text style={[styles.texteRenvoi, ouvert && styles.texteRenvoiOuvert]}>{texte}</Text>
    </Pressable>
  );
}

/**
 * F0.14 (RD-3, RD-8, design §2) — la carte d'un refus de débit. NEUTRE :
 * fond gris, texte ordinaire, horloge — jamais la couleur d'une erreur, parce
 * que la personne n'a rien fait de mal. Région vivante polie : le lecteur
 * d'écran l'annonce quand elle paraît, sans couper la parole.
 */
export function CarteAttente({ texte }: { readonly texte: string }) {
  return (
    <View style={styles.attente} accessibilityLiveRegion="polite">
      <IconeHorloge taille={16} couleur={PALETTE.texteSecondaire} />
      <Text style={styles.attenteTexte}>{texte}</Text>
    </View>
  );
}

/** F0.14 (RD-7, design §3) — « Vous ne recevez rien ? », au troisième envoi. */
export function AideSansCode({
  titre,
  points,
  lien,
  surLien,
}: {
  readonly titre: string;
  readonly points: readonly string[];
  readonly lien: string;
  readonly surLien: () => void;
}) {
  return (
    <View style={styles.sansCode}>
      <Text style={styles.sansCodeTitre} accessibilityRole="header">
        {titre}
      </Text>
      {points.map((p) => (
        <Text key={p} style={styles.sansCodePoint}>
          {`·  ${p}`}
        </Text>
      ))}
      <Pressable onPress={surLien} accessibilityRole="button" style={styles.sansCodeLien}>
        <Text style={styles.sansCodeLienTexte}>{lien}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  attente: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    padding: 12,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    backgroundColor: PALETTE.fondBandeau,
  },
  attenteTexte: { flex: 1, fontSize: 14, lineHeight: 20, color: PALETTE.texte },
  sansCode: { marginTop: 16, gap: 4 },
  sansCodeTitre: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: PALETTE.texte },
  sansCodePoint: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  sansCodeLien: { minHeight: 48, justifyContent: 'center' },
  sansCodeLienTexte: { fontSize: 16, color: PALETTE.action, textDecorationLine: 'underline' },
  // Deux lignes réservées : le malgache est ~30 % plus long que le français,
  // et sans cette hauteur fixe les deux versions n'auraient pas le même
  // rythme vertical — le titre pousserait tout le reste d'une ligne.
  boiteTitre: { height: 88, justifyContent: 'flex-end' },
  titre: {
    fontFamily: SERIF,
    fontSize: 27,
    lineHeight: 32,
    fontWeight: '500',
    color: PALETTE.texte,
  },

  soutien: {
    minHeight: 42,
    marginTop: 10,
    fontSize: 14,
    lineHeight: 20,
    color: PALETTE.texteSecondaire,
  },
  aide: { marginTop: 12, fontSize: 12.5, lineHeight: 18, color: PALETTE.texteSecondaire },

  bloc: { marginTop: 22 },
  // `letterSpacing` se compte en points sur React Native, pas en `em` : les
  // .13em de la maquette valent 11 × 0,13 à cette taille.
  label: {
    marginBottom: 9,
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 11 * 0.13,
    color: PALETTE.texteSecondaire,
  },
  boite: {
    height: HAUTEUR_CONTROLE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    borderRadius: RAYONS.champ,
    borderWidth: 1.5,
    borderColor: PALETTE.bordure,
    backgroundColor: PALETTE.fond,
  },
  boiteFautive: { borderColor: PALETTE.danger },
  saisie: { flex: 1, fontSize: 16, color: PALETTE.texte, padding: 0 },
  unite: { fontSize: 16, color: PALETTE.texteSecondaire },

  ligneErreur: { flexDirection: 'row', alignItems: 'flex-start', gap: ESPACE.s, marginTop: 12 },
  texteErreur: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
    color: PALETTE.danger,
  },

  bouton: {
    height: HAUTEUR_CONTROLE,
    marginBottom: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: RAYONS.pilule,
    borderWidth: 1.5,
  },
  boutonActif: { backgroundColor: PALETTE.action, borderColor: PALETTE.action },
  boutonPresse: { opacity: 0.88 },
  // Un CONTOUR vide, pas un aplat grisé : la différence se voit sans couleur.
  boutonEteint: { backgroundColor: PALETTE.fond, borderColor: PALETTE.texteSecondaire },
  libelle: { fontSize: 16, fontWeight: '500' },
  libelleActif: { color: PALETTE.texteInverse },
  libelleEteint: { color: PALETTE.texteSecondaire },

  renvoi: {
    minHeight: CASE.hauteur - ESPACE.s,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  texteRenvoi: { fontSize: 14, fontWeight: '500', color: PALETTE.texteSecondaire },
  // Ouvert, il gagne un SOULIGNEMENT en plus de sa couleur.
  texteRenvoiOuvert: { color: PALETTE.action, textDecorationLine: 'underline' },
});
