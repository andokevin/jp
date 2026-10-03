/**
 * Le badge « Boutique vérifiée » — la géométrie, sans React Native (F0.7)
 *
 * Ce fichier ne fait que des calculs : il s'éprouve dans un test Node, sans
 * téléphone. Le composant `BadgeVerifie.tsx` les applique.
 *
 * **Le problème qu'il résout** : la petite pastille fait ~26 dp de haut, mais
 * un appui l'ouvre — et un doigt ne vise pas 26 dp sur une ligne de liste. La
 * zone sensible est donc agrandie autour de la pastille (`hitSlop`) jusqu'aux
 * 48 dp du design system, sans grossir ce qu'on voit.
 */
import { MIN_TAP_TARGET, verifiedBadge, type VerifiedBadgeSize } from '@jp/ui';

/** La marge verticale intérieure de la pastille, par taille. */
export const PADDING_VERTICAL: Readonly<Record<VerifiedBadgeSize, number>> = {
  small: 4,
  medium: 6,
  large: 8,
};

/** L'écart entre le bouclier et le texte. */
export const ECART_ICONE = 4;

/** La hauteur visible de la pastille : la plus haute de ses deux lignes, plus les marges. */
export function hauteurPastille(taille: VerifiedBadgeSize): number {
  const b = verifiedBadge(taille, '');
  return Math.max(b.typography.lineHeight, b.iconSize) + 2 * PADDING_VERTICAL[taille];
}

export interface ZoneTouchable {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/**
 * Le `hitSlop` qui porte la zone sensible à 48 dp de haut.
 *
 * **Seulement en hauteur.** La pastille fait toujours plus de 48 dp de large —
 * un bouclier et un mot de quinze lettres —, et l'élargir mordrait sur le nom
 * de la boutique, qui se touche aussi.
 */
export function zoneTouchable(taille: VerifiedBadgeSize): ZoneTouchable {
  const manque = Math.max(0, MIN_TAP_TARGET - hauteurPastille(taille));
  const demi = Math.ceil(manque / 2);
  return { top: demi, bottom: demi, left: 0, right: 0 };
}
