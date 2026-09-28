/**
 * Le thème natif — les jetons, plus les écarts assumés
 *
 * **Il a quitté `features/identite` avec les composants qu'il habille**
 * *(F0.2)*. Un écran de réglages qui serait allé chercher son thème dans la
 * fonctionnalité « identité » aurait couplé deux domaines pour une palette
 * qui n'appartient ni à l'un ni à l'autre.
 *
 * **Les couleurs ne sont pas écrites ici, elles sont LUES depuis `@jp/ui`**,
 * exactement comme du côté web. Ce qui change entre les deux plateformes,
 * ce sont les DIMENSIONS, et la maquette native en donne de différentes :
 * elle dessine pour un pouce, pas pour un curseur.
 *
 * Les écarts avec `apps/web`, tous voulus par `JP Auth Flow.dc.html` :
 *
 *   | | natif | web |
 *   |---|---|---|
 *   | hauteur de contrôle | **56** | 52 |
 *   | rayon de champ | **16** | 14 |
 *   | cases du code | **48 × 56**, écart 8 | 56 × 56, écart 12 |
 *   | bouton principal | **collé en bas** | à la suite du contenu |
 *   | bascule de langue | **absente** | présente |
 *
 * Les deux derniers sont les seuls qui touchent à la STRUCTURE. Le bouton
 * collé en bas met l'action sous le pouce ; sur un écran de cinq pouces, un
 * bouton au fil du contenu se retrouve au milieu, là où la main ne va pas.
 * Et la bascule de langue n'existe pas ici parce que le système en donne
 * déjà une : l'application suit la langue de l'appareil.
 *
 * Les couleurs, elles, restent celles des jetons — pas les hexadécimaux de la
 * maquette. `#6B6B6B` y sert de texte secondaire là où `@jp/ui` donne
 * `#52525B` : plus sombre, donc plus contrasté, et c'est le sens dans lequel
 * on accepte de dévier *(C2)*.
 */
import { accent, MIN_TAP_TARGET, COLORS, SPACING, RADIUS } from '@jp/ui';

/** Le framboise de la maquette — l'accent « beauté » du design system. */
export const ACTION = accent('beaute');

/** Le violet des jetons, réservé au wordmark. Jamais un bouton *(D-22)*. */
export const IDENTITE = COLORS.identity;

/**
 * La hauteur des contrôles : 56, au-dessus des 48 du design system.
 *
 * `Math.max` plutôt que `56` en dur — si la cible minimale du design system
 * montait un jour à 60, cette ligne suivrait au lieu de devenir un mensonge.
 */
export const HAUTEUR_CONTROLE = Math.max(56, MIN_TAP_TARGET);

/** Les six cases : plus étroites que hautes, pour tenir sur 360 dp de large. */
export const CASE = { largeur: 48, hauteur: 56, ecart: SPACING.s } as const;

/**
 * Un voile de couleur sur le fond blanc — les aplats doux des bannières.
 *
 * **Aucune teinte n'est écrite à la main.** La maquette propose des verts et
 * des gris-bleu pâles qui ne sont dans aucun jeton ; les recopier en
 * hexadécimal créerait une seconde palette, qui divergerait de la première au
 * premier changement de marque. Ici, chaque aplat DÉRIVE du jeton qu'il
 * accompagne : le fond d'une bannière de succès est le vert du succès, à dix
 * pour cent.
 *
 * L'écart avec la maquette est donc assumé et borné : le gris-bleu de l'encart
 * de sécurité devient un gris neutre. Ce qui porte le sens — neutre, jamais
 * anxiogène — est conservé ; c'est la teinte qui cède, pas la règle.
 */
export function voile(couleur: string, opacite: number): string {
  const [r, v, b] = composantes(couleur);
  return `rgba(${r}, ${v}, ${b}, ${opacite})`;
}

/**
 * Le même voile, APLATI sur le blanc, en hexadécimal.
 *
 * Il n'existe que pour les tests : `contrast()` de `@jp/ui` ne sait pas lire
 * une couleur translucide, et un contraste qu'on ne peut pas calculer est un
 * contraste que personne ne vérifie.
 */
export function surBlanc(couleur: string, opacite: number): string {
  const canaux = composantes(couleur).map((c) => Math.round(c * opacite + 255 * (1 - opacite)));
  return `#${canaux.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

function composantes(hex: string): readonly [number, number, number] {
  const n = hex.replace('#', '');
  return [
    Number.parseInt(n.slice(0, 2), 16),
    Number.parseInt(n.slice(2, 4), 16),
    Number.parseInt(n.slice(4, 6), 16),
  ];
}

/** L'opacité des aplats doux, écrite une fois pour que les bannières se ressemblent. */
export const VOILE = 0.1;

export const PALETTE = {
  fond: COLORS.background,
  fondBandeau: COLORS.backgroundSecondary,
  bordure: COLORS.border,
  texte: COLORS.text,
  texteSecondaire: COLORS.textSecondary,
  texteInverse: COLORS.textInverse,
  action: ACTION,
  identite: IDENTITE,
  danger: COLORS.danger,
  succes: COLORS.success,
  /** Les trois aplats doux, dérivés de leur jeton — voir `voile`. */
  fondSucces: voile(COLORS.success, VOILE),
  fondDanger: voile(COLORS.danger, VOILE),
  fondIdentite: voile(COLORS.identity, VOILE),
} as const;

export const ESPACE = SPACING;
export const RAYONS = {
  champ: RADIUS.large,
  case: 14,
  pilule: RADIUS.round,
  /** F0.14 — la carte neutre d'attente. */
  carte: RADIUS.medium,
} as const;

/**
 * La serif éditoriale du wordmark et des titres.
 *
 * `@jp/ui` ne porte aucun jeton de fonte : le design system décrit des
 * couleurs et des espacements, pas des familles. Le repli est explicite —
 * sans Newsreader chargée par `expo-font`, on tombe sur la serif système
 * plutôt que sur la sans, et le rythme de la maquette tient encore.
 */
export const SERIF = 'Newsreader, Georgia, serif';
