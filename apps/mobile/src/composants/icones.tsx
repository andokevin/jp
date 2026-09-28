/**
 * Les cinq icônes du parcours — F0.1
 *
 * **Elles ne sont pas décoratives.** La règle `R-Z1` interdit qu'un état soit
 * porté par la couleur seule : le rouge de l'erreur et le gris du bouton
 * désactivé sont indiscernables en plein soleil sur un écran d'entrée de
 * gamme, et pour une bonne part des daltonismes. Chacune de ces icônes est
 * donc la SECONDE marque d'un état — le cadenas dit « fermé », le triangle
 * dit « faute », sans qu'on ait à distinguer une teinte.
 *
 * Les tracés viennent tels quels de `JP Auth Flow.dc.html` : même boîte
 * 24 × 24, même épaisseur 2,75, mêmes extrémités arrondies. Les redessiner
 * « à peu près » ferait diverger deux dessins censés être un seul.
 *
 * Rendues par `react-native-svg` plutôt que composées de `View` : trois des
 * cinq portent des arcs, et un arc simulé par un carré bordé que l'on fait
 * pivoter est le genre d'astuce qui survit mal à la première retouche.
 */
import { Circle, Path, Rect, Svg } from 'react-native-svg';

/** Les traits communs : c'est ce qui fait que les cinq se ressemblent. */
const TRAIT = { strokeWidth: 2.75, strokeLinecap: 'round', fill: 'none' } as const;

interface ProprietesIcone {
  readonly taille: number;
  readonly couleur: string;
}

export function IconeSansReseau({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Path
        {...TRAIT}
        stroke={couleur}
        d="M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 4-2.6M1.4 9.4a15 15 0 0 1 5-3.3M22.6 9.4a15 15 0 0 0-9.3-3.2M12 20h.01"
      />
    </Svg>
  );
}

/** Le triangle qui se pose DANS le champ fautif — il désigne la saisie. */
export function IconeAlerteTriangle({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Path
        {...TRAIT}
        stroke={couleur}
        d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"
      />
      <Path {...TRAIT} stroke={couleur} d="M12 9v4M12 17h.01" />
    </Svg>
  );
}

/** Le cercle qui précède le MESSAGE d'erreur — il désigne la phrase. */
export function IconeAlerteCercle({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Circle {...TRAIT} stroke={couleur} cx={12} cy={12} r={9.5} />
      <Path {...TRAIT} stroke={couleur} d="M12 7.5v5M12 16.2h.01" />
    </Svg>
  );
}

export function IconeHorloge({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Circle {...TRAIT} stroke={couleur} cx={12} cy={12} r={9.5} />
      <Path {...TRAIT} stroke={couleur} d="M12 7.5V12l3 2" />
    </Svg>
  );
}

/**
 * Le cadenas — la marque non colorée de « pas encore ouvert ».
 *
 * Il paraît deux fois : sur le bouton principal tant que la saisie est
 * incomplète, et sur le renvoi de code tant que la minute de débit n'est pas
 * écoulée *(R-C7)*. Deux verrous de nature différente, une même promesse :
 * ce n'est pas cassé, c'est fermé, et ça s'ouvrira.
 */
export function IconeCadenas({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Rect {...TRAIT} stroke={couleur} x={4} y={10.5} width={16} height={10} rx={2.5} />
      <Path {...TRAIT} stroke={couleur} d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
    </Svg>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// F0.2 — les icônes des appareils et de la preuve d'identité
//
// Même règle qu'au-dessus : aucune n'est décorative. Le bouclier dit
// « sécurité » là où le texte dit « confirmez » ; la coche verte double le
// vert de la bannière, qui ne doit jamais porter seul le sens *(R-Z1)* ; et
// les deux silhouettes d'appareil distinguent un téléphone d'un navigateur
// sans qu'on ait à lire le libellé — celui-là vient de l'appareil, donc il
// n'est pas fiable.
// ═══════════════════════════════════════════════════════════════════════════

/** Le bouclier de la preuve d'identité et de l'encart de sécurité. */
export function IconeBouclier({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Path
        {...TRAIT}
        stroke={couleur}
        d="M12 2.8 4.5 6v6c0 4.4 3.2 7.8 7.5 9.2 4.3-1.4 7.5-4.8 7.5-9.2V6z"
      />
    </Svg>
  );
}

/** Le bouclier COCHÉ — « votre compte est parfaitement sécurisé ». */
export function IconeBouclierCoche({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Path
        {...TRAIT}
        stroke={couleur}
        d="M12 2.8 4.5 6v6c0 4.4 3.2 7.8 7.5 9.2 4.3-1.4 7.5-4.8 7.5-9.2V6z"
      />
      <Path {...TRAIT} stroke={couleur} d="m9 11.8 2.2 2.2 4-4" />
    </Svg>
  );
}

/** La coche pleine de la bannière de succès. */
export function IconeCoche({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Circle {...TRAIT} stroke={couleur} cx={12} cy={12} r={9.5} />
      <Path {...TRAIT} stroke={couleur} d="m8 12.3 2.6 2.6L16 9.5" />
    </Svg>
  );
}

/**
 * La croix — F0.9 (fermer le bandeau « Connexion lente ») et F0.11 (les
 * conséquences d'une suppression). Un `×` typographique changerait de dessin et
 * de graisse selon la police du système ; ce tracé ne change pas.
 */
export function IconeCroix({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Path {...TRAIT} stroke={couleur} d="M6 6l12 12M18 6 6 18" />
    </Svg>
  );
}

export function IconeTelephone({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Rect {...TRAIT} stroke={couleur} x={6.5} y={2.5} width={11} height={19} rx={2.5} />
      <Path {...TRAIT} stroke={couleur} d="M12 18.2h.01" />
    </Svg>
  );
}

export function IconeOrdinateur({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Rect {...TRAIT} stroke={couleur} x={2.5} y={4} width={19} height={12.5} rx={2.5} />
      <Path {...TRAIT} stroke={couleur} d="M8.5 20.5h7" />
    </Svg>
  );
}

/** La flèche qui sort — le dialogue de déconnexion groupée. */
export function IconeSortie({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Path {...TRAIT} stroke={couleur} d="M10 4.5H5.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H10" />
      <Path {...TRAIT} stroke={couleur} d="M15.5 8 20 12l-4.5 4M20 12H9" />
    </Svg>
  );
}

/** Le « Réessayer » de l'état d'erreur. */
export function IconeRafraichir({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Path {...TRAIT} stroke={couleur} d="M20 5.5v5h-5" />
      <Path {...TRAIT} stroke={couleur} d="M19.4 14a7.7 7.7 0 1 1-1.6-7.6L20 8.6" />
    </Svg>
  );
}

/**
 * L'œil du champ de mot de passe, ouvert ou barré.
 *
 * Un seul composant pour les deux états : la barre est la MÊME icône plus un
 * trait. Deux dessins séparés auraient divergé au premier ajustement, et
 * l'état « masqué » doit rester reconnaissable comme la négation de l'autre.
 */
export function IconeOeil({
  taille,
  couleur,
  barre,
}: ProprietesIcone & { readonly barre?: boolean }) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Path
        {...TRAIT}
        stroke={couleur}
        d="M1.8 12S5.5 5.5 12 5.5 22.2 12 22.2 12 18.5 18.5 12 18.5 1.8 12 1.8 12z"
      />
      <Circle {...TRAIT} stroke={couleur} cx={12} cy={12} r={3} />
      {barre ? <Path {...TRAIT} stroke={couleur} d="M3 3l18 18" /> : null}
    </Svg>
  );
}

/** La flèche de retour de l'en-tête « ‹ Paramètres ». */
export function IconeRetour({ taille, couleur }: ProprietesIcone) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24">
      <Path {...TRAIT} stroke={couleur} d="M14.5 5 8 12l6.5 7" />
    </Svg>
  );
}
