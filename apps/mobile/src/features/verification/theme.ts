/**
 * Le thème de la vérification — les tons, et les dimensions touchables
 *
 * **Aucune couleur n'est écrite ici non plus** : tout vient de `@jp/ui`, via le
 * thème de l'identité pour ce que les deux parcours partagent. Ce fichier
 * n'ajoute qu'une chose, et c'est la seule qui soit propre à F0.6 : la table
 * des **tons**.
 *
 * **Pourquoi une table de tons plutôt qu'une couleur par composant.** Cet écran
 * raconte quatre choses différentes — une preuve en cours, un refus, un succès,
 * une absence d'information — et chacune revient dans trois composants : la
 * vignette, la bordure de carte, la bannière du studio. Écrite trois fois, la
 * correspondance dérive : c'est ainsi qu'un badge « vérifiée » finit framboise
 * et qu'un bouton finit violet, ce que `D-22` interdit.
 *
 * **Et pourquoi ce fichier n'importe pas React Native** : il doit être lisible
 * par un test Node. Les contrastes et les cibles tactiles sont des promesses
 * faites au terrain *(C1, C2)* ; une promesse qu'aucun test ne peut lire n'est
 * pas tenue, elle est espérée.
 */
import { COLORS, MIN_TAP_TARGET } from '@jp/ui';

import { PALETTE } from '../../composants/theme.js';

/** Les quatre choses que l'écran peut avoir à dire. */
export type Ton = 'preuve' | 'alerte' | 'succes' | 'neutre';

/**
 * Le violet PROUVE, le rouge alerte, le vert confirme, le gris ne dit rien.
 *
 * Le framboise n'y est pas, et c'est le point : il est réservé à l'action
 * *(`D-22`)*. Un ton qui pourrait le rendre ferait tôt ou tard un badge
 * framboise ou un bloc de statut qu'on aurait envie de toucher.
 */
export const TONS: Readonly<Record<Ton, string>> = {
  preuve: PALETTE.identite,
  alerte: PALETTE.danger,
  succes: COLORS.success,
  neutre: PALETTE.texteSecondaire,
};

/**
 * Le voile des vignettes — `1A`, soit environ 10 % d'opacité.
 *
 * Un aplat plein derrière un pictogramme passerait le contraste et **raterait
 * l'écran** : sur un téléphone d'entrée de gamme en plein soleil, une surface
 * saturée de 84 dp attire l'œil avant le titre qu'elle est censée annoncer.
 */
export const VOILE = '1A';

/**
 * La cible tactile, reprise du design system et **jamais réécrite en dur**.
 *
 * `MIN_TAP_TARGET` et non `48` : le jour où le design system monte à 60, cette
 * ligne suit au lieu de devenir un mensonge. C'est la même raison qui fait que
 * `HAUTEUR_CONTROLE` de F0.1 s'écrit `Math.max(56, MIN_TAP_TARGET)`.
 */
export const CIBLE = MIN_TAP_TARGET;

/** Les dimensions de l'écran de statut, nommées pour être vérifiables. */
export const VIGNETTE = 84;
export const PUCE = 26;
