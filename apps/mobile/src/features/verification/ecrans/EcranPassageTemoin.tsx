/**
 * Écran B — le passage de témoin
 *
 * **C'est l'écran le plus important du parcours, et il ne fait rien.** Il
 * prévient qu'on va sortir de l'application, dit les trois choses qui vont se
 * passer, et annonce la langue. Sans lui, la personne bascule sans crier gare
 * dans une interface qui n'est pas la nôtre, en français *(`DP-19`)*, et
 * appelle le support pour demander si elle est encore sur JP.
 *
 * Les trois lignes sont numérotées, dans l'ordre, y compris la troisième — « on
 * revient ici automatiquement ». C'est celle qui évite qu'on referme tout au
 * moment où le navigateur rend la main.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { VERIFICATION_LABELS, type ScreenLanguage } from '@jp/identite';

import { BoutonPrincipal } from '../../identite/composants/champs.js';
import { ESPACE, PALETTE, RAYONS } from '../../identite/theme.js';
import { CIBLE } from '../theme.js';
import { EtapeNumerotee } from '../composants/blocs.js';
import { Ressort } from '../composants/cadre.js';

/**
 * La carte d'identité dessinée, sans fichier image.
 *
 * Trois `View` valent mieux qu'un PNG : rien à charger sur un réseau lent,
 * rien à décliner en trois densités, et la couleur suit les jetons. Elle est
 * `accessibilityElementsHidden` — décorative, elle n'apporte rien à qui ne la
 * voit pas, et la lire en ferait une ligne de bruit avant les trois vraies.
 */
function IllustrationPiece() {
  return (
    <View
      style={styles.cadreIllustration}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.carte}>
        <View style={styles.portrait} />
        <View style={styles.lignes}>
          <View style={[styles.ligne, { width: 58 }]} />
          <View style={[styles.ligne, { width: 40 }]} />
          <View style={[styles.ligne, { width: 50 }]} />
        </View>
      </View>
    </View>
  );
}

export function EcranPassageTemoin({
  language,
  offline,
  pending,
  surDepart,
  surPlusTard,
}: {
  readonly language: ScreenLanguage;
  readonly offline: boolean;
  readonly pending: boolean;
  readonly surDepart: () => void;
  readonly surPlusTard: () => void;
}) {
  const t = VERIFICATION_LABELS[language];

  return (
    <>
      <IllustrationPiece />

      <EtapeNumerotee numero={1} texte={t.handoffStep1} {...(offline ? { eteinte: true } : {})} />
      <EtapeNumerotee numero={2} texte={t.handoffStep2} {...(offline ? { eteinte: true } : {})} />
      <EtapeNumerotee numero={3} texte={t.handoffStep3} {...(offline ? { eteinte: true } : {})} />

      <View style={styles.separateur} />
      {/*
       * L'avertissement de langue est en gris, discret, et il est là : une
       * personne qui lit le malgache depuis trois écrans doit savoir AVANT de
       * partir que la suite sera en français *(`DP-19`)*. Le découvrir sur
       * place, c'est abandonner.
       */}
      <Text style={styles.note}>{t.handoffLanguageNotice}</Text>

      <Ressort />

      <BoutonPrincipal
        libelle={t.handoffButton}
        libelleAttente={t.waiting}
        enCours={pending}
        actif={!offline && !pending}
        surAppui={surDepart}
      />
      <Pressable onPress={surPlusTard} accessibilityRole="button" style={styles.plusTard}>
        <Text style={styles.plusTardTexte}>{t.handoffLater}</Text>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  cadreIllustration: {
    height: 150,
    marginTop: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.champ,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    backgroundColor: PALETTE.fondBandeau,
  },
  carte: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: PALETTE.identite,
    backgroundColor: PALETTE.fond,
  },
  portrait: { width: 34, height: 42, borderRadius: 4, backgroundColor: PALETTE.bordure },
  lignes: { gap: 7 },
  ligne: { height: 5, borderRadius: 3, backgroundColor: PALETTE.identite, opacity: 0.55 },

  separateur: {
    marginTop: ESPACE.m,
    height: StyleSheet.hairlineWidth,
    backgroundColor: PALETTE.bordure,
  },
  note: { marginTop: 14, fontSize: 12.5, lineHeight: 18, color: PALETTE.texteSecondaire },

  // Un lien secondaire reste une cible tactile entière *(C1)*.
  plusTard: { minHeight: CIBLE, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  plusTardTexte: { fontSize: 14, fontWeight: '500', color: PALETTE.texteSecondaire },
});
