/**
 * Le badge « Boutique vérifiée » — F0.7, rendu React Native
 *
 * **Un seul composant pour les huit emplacements** *(spec F0.7 fonctionnel
 * §2)*. Il ne choisit rien : la couleur, l'icône et les dimensions viennent de
 * `verifiedBadge` (`@jp/ui`), le texte des libellés partagés. Ce fichier ne
 * fait que les poser à l'écran.
 *
 * Il ne s'affiche que si l'appelant le pose : une boutique non vérifiée n'a
 * **rien** à sa place — ni pastille grise, ni « non vérifiée ». C'est à
 * l'écran de faire `{boutique.verifiee ? <BadgeVerifie … /> : null}`.
 *
 * **Le badge ne passe jamais à la ligne** *(RG-7)* : `numberOfLines={1}` et
 * `flexShrink: 0`. Quand la place manque, c'est le nom de la boutique, posé à
 * côté avec `numberOfLines={1}` et `flexShrink: 1`, qui se tronque.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { SHIELD_CHECK_ICON, verifiedBadge, type VerifiedBadgeSize } from '@jp/ui';
import { VERIFICATION_LABELS, type ScreenLanguage } from '@jp/identite';

import { ECART_ICONE, PADDING_VERTICAL, zoneTouchable } from './badge.js';
import { FeuilleBadge } from './FeuilleBadge.js';

export function BadgeVerifie({
  taille,
  langue,
}: {
  readonly taille: VerifiedBadgeSize;
  readonly langue: ScreenLanguage;
}) {
  const [ouverte, setOuverte] = useState(false);
  const texte = VERIFICATION_LABELS[langue].verifiedBadge;
  const d = verifiedBadge(taille, texte);

  return (
    <>
      <Pressable
        onPress={() => setOuverte(true)}
        hitSlop={zoneTouchable(taille)}
        accessibilityRole="button"
        accessibilityLabel={texte}
        accessibilityHint={VERIFICATION_LABELS[langue].badgeSheetTitle}
        style={[
          styles.pastille,
          {
            backgroundColor: d.background,
            borderRadius: d.radius,
            paddingHorizontal: d.paddingH,
            paddingVertical: PADDING_VERTICAL[taille],
          },
        ]}
      >
        <Svg width={d.iconSize} height={d.iconSize} viewBox={SHIELD_CHECK_ICON.viewBox}>
          {SHIELD_CHECK_ICON.paths.map((chemin) => (
            <Path
              key={chemin}
              d={chemin}
              stroke={d.textColor}
              strokeWidth={SHIELD_CHECK_ICON.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))}
        </Svg>
        <Text
          numberOfLines={1}
          style={{
            color: d.textColor,
            fontSize: d.typography.size,
            lineHeight: d.typography.lineHeight,
            fontWeight: '600',
          }}
        >
          {texte}
        </Text>
      </Pressable>
      <FeuilleBadge ouverte={ouverte} langue={langue} fermer={() => setOuverte(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  pastille: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: ECART_ICONE,
    // RG-7 : la pastille ne rétrécit jamais ; c'est son voisin qui cède.
    flexShrink: 0,
  },
});
