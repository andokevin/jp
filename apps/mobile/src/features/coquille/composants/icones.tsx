/**
 * Les icônes de la coquille — onglets, cloche, chevron.
 *
 * Même boîte 24 × 24 et traits arrondis que `composants/icones.tsx`, un trait
 * plus fin (2) : une barre d'onglets en porte quatre côte à côte. Chaque icône
 * est doublée d'un libellé (R-Z1) : l'onglet actif se reconnaît à sa couleur
 * ET à son libellé, jamais à la couleur seule.
 */
import type { ColorValue } from 'react-native';
import { Circle, Path, Svg } from 'react-native-svg';

const TRAIT = {
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  fill: 'none',
} as const;

interface ProprietesIcone {
  readonly taille: number;
  /** `ColorValue` : la barre d'onglets passe la sienne telle quelle. */
  readonly couleur: ColorValue;
}

export function IconeAccueil({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Path
        {...TRAIT}
        stroke={couleur}
        d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"
      />
    </Svg>
  );
}

export function IconePanier({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Path
        {...TRAIT}
        stroke={couleur}
        d="M5 8h14l-1.2 11.1a2 2 0 0 1-2 1.9H8.2a2 2 0 0 1-2-1.9z"
      />
      <Path {...TRAIT} stroke={couleur} d="M9 8V7a3 3 0 0 1 6 0v1" />
    </Svg>
  );
}

export function IconeCommandes({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Path {...TRAIT} stroke={couleur} d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z" />
      <Path {...TRAIT} stroke={couleur} d="M3.5 7.5 12 12l8.5-4.5M12 12v9" />
    </Svg>
  );
}

export function IconeMoi({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Circle {...TRAIT} stroke={couleur} cx={12} cy={8} r={4} />
      <Path {...TRAIT} stroke={couleur} d="M4 21a8 8 0 0 1 16 0" />
    </Svg>
  );
}

export function IconeCloche({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Path {...TRAIT} stroke={couleur} d="M6 9a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
      <Path {...TRAIT} stroke={couleur} d="M10.3 21a2 2 0 0 0 3.4 0" />
    </Svg>
  );
}

export function IconeChevron({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Path {...TRAIT} stroke={couleur} d="m9 6 6 6-6 6" />
    </Svg>
  );
}
