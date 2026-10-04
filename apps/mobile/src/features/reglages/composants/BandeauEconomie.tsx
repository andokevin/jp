/**
 * Le bandeau « Connexion lente » — F0.9, design §3
 *
 * **Il propose, il ne bascule pas** (RE-3). Visible selon `bannerVisible` :
 * réseau lent, mode inactif, pas tu depuis moins de 24 h, et en ligne — hors
 * ligne, le bandeau hors ligne parle seul.
 *
 * Deux règles de comportement, tenues ici :
 *   · **une fois montré, il reste** jusqu'à un geste (Activer, croix) ou la
 *     navigation suivante, même si le réseau redevient rapide : un bandeau qui
 *     va et vient au gré d'un réseau qui oscille ferait sauter le contenu ;
 *   · **« Activer » le change sur place** en « Économie de données activée. —
 *     Modifier », sans minuteur : le bandeau dit « mode léger », le réglage
 *     s'appelle « Économie de données » ; sans ce lien entre les deux noms, on
 *     ne retrouverait pas le réglage demain.
 *
 * **La navigation suivante le retire** : la route le remonte (clé changée) à
 * chaque retour sur l'écran, et la règle est relue.
 *
 * Sous `BandeauCompte` quand les deux s'affichent : ce qui dure et ne se ferme
 * pas se lit d'abord.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, MIN_TAP_TARGET, SPACING, TYPOGRAPHY } from '@jp/ui';
import { bannerVisible, DATA_SAVER_LABELS, type ScreenLanguage } from '@jp/identite';

import { IconeCroix } from '../../../composants/icones.js';
import { PALETTE } from '../../../composants/theme.js';
import { useEconomie } from '../../../noyau/EconomieContexte.js';

type Etat = 'cache' | 'propose' | 'active';

export function BandeauEconomie({
  langue,
  surModifier,
}: {
  readonly langue: ScreenLanguage;
  readonly surModifier: () => void;
}) {
  const e = useEconomie();
  const t = DATA_SAVER_LABELS[langue];
  const [etat, setEtat] = useState<Etat>('cache');

  const doitProposer = bannerVisible({
    actif: e.actif,
    horsLigne: e.horsLigne,
    lent: e.lent,
    tuJusquA: e.tuJusquA,
    maintenant: Date.now(),
  });
  // On n'ENTRE dans « propose » que par la règle ; on n'en sort que par un
  // geste — voir l'en-tête.
  useEffect(() => {
    if (doitProposer) setEtat((x) => (x === 'cache' ? 'propose' : x));
  }, [doitProposer]);

  // Mais l'état local suit la VALEUR réelle : activé depuis `/economie` alors
  // qu'on proposait, ou désactivé après « Activer » puis « Modifier », le
  // bandeau dirait le contraire de ce qui est (défaut trouvé en revue).
  useEffect(() => {
    if (etat === 'propose' && e.actif) setEtat('cache');
    if (etat === 'active' && !e.actif) setEtat('cache');
  }, [etat, e.actif]);

  // iOS n'a pas de région vivante : l'apparition s'annonce à la main. Android
  // la lit par `accessibilityLiveRegion` — l'annoncer aussi la ferait lire deux fois.
  useEffect(() => {
    if (etat === 'propose' && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(t.dataSaverBannerText);
    }
  }, [etat, t.dataSaverBannerText]);

  if (etat === 'cache' || e.horsLigne) return null;

  const activer = () => {
    e.basculer(true);
    setEtat('active');
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(t.dataSaverBannerDone);
  };
  const fermer = () => {
    if (etat === 'propose') e.taireBandeau();
    setEtat('cache');
  };

  return (
    <View style={styles.bandeau} accessibilityLiveRegion="polite">
      <Text style={styles.texte}>
        {etat === 'propose' ? t.dataSaverBannerText : t.dataSaverBannerDone}
      </Text>
      <Pressable
        onPress={etat === 'propose' ? activer : surModifier}
        // « Activer » agit sur place ; « Modifier » ouvre un autre écran.
        accessibilityRole={etat === 'propose' ? 'button' : 'link'}
        {...(etat === 'propose' ? { accessibilityLabel: t.dataSaverBannerActivateA11y } : {})}
        style={styles.action}
      >
        <Text style={styles.actionTexte}>
          {etat === 'propose' ? t.dataSaverBannerActivate : t.dataSaverBannerChange}
        </Text>
      </Pressable>
      <Pressable
        onPress={fermer}
        accessibilityRole="button"
        accessibilityLabel={t.dataSaverBannerDismissA11y}
        style={styles.croix}
      >
        <IconeCroix taille={16} couleur={COLORS.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bandeau: {
    minHeight: MIN_TAP_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.s,
    paddingVertical: SPACING.s,
    paddingLeft: SPACING.m,
    backgroundColor: COLORS.backgroundSecondary,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
  },
  texte: {
    flex: 1,
    fontSize: TYPOGRAPHY.body.size,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    color: COLORS.text,
  },
  action: { minWidth: MIN_TAP_TARGET, minHeight: MIN_TAP_TARGET, justifyContent: 'center' },
  actionTexte: {
    fontSize: TYPOGRAPHY.body.size,
    fontWeight: '700',
    color: PALETTE.action,
    textDecorationLine: 'underline',
  },
  croix: {
    width: MIN_TAP_TARGET,
    height: MIN_TAP_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
