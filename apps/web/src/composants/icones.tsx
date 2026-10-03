/**
 * Les icônes du web — F0.2
 *
 * **Aucune n'est décorative** *(R-Z1)* : le framboise et le violet de la marque
 * ont 1,08:1 de contraste entre eux, et un vert et un gris se ressemblent sur
 * un écran d'entrée de gamme en plein soleil. Chacune est donc la SECONDE
 * marque d'un état — le bouclier dit « sécurité », la coche dit « fait », la
 * silhouette dit « téléphone » ou « navigateur ».
 *
 * Mêmes tracés que le natif, à `react-native-svg` près : même boîte 24 × 24,
 * même épaisseur, mêmes extrémités arrondies. Les redessiner « à peu près »
 * ferait diverger deux dessins censés être un seul.
 *
 * `aria-hidden` sur toutes : elles accompagnent un texte, jamais ne le
 * remplacent. Une icône annoncée en plus de sa phrase ferait lire deux fois la
 * même information à un lecteur d'écran.
 */
import type { SVGProps } from 'react';

function Svg({
  taille,
  children,
}: {
  readonly taille: number;
  readonly children: SVGProps<SVGSVGElement>['children'];
}) {
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.75"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function IconeBouclier({ taille = 18 }: { readonly taille?: number }) {
  return (
    <Svg taille={taille}>
      <path d="M12 2.8 4.5 6v6c0 4.4 3.2 7.8 7.5 9.2 4.3-1.4 7.5-4.8 7.5-9.2V6z" />
    </Svg>
  );
}

export function IconeBouclierCoche({ taille = 22 }: { readonly taille?: number }) {
  return (
    <Svg taille={taille}>
      <path d="M12 2.8 4.5 6v6c0 4.4 3.2 7.8 7.5 9.2 4.3-1.4 7.5-4.8 7.5-9.2V6z" />
      <path d="m9 11.8 2.2 2.2 4-4" />
    </Svg>
  );
}

export function IconeCoche({ taille = 16 }: { readonly taille?: number }) {
  return (
    <Svg taille={taille}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="m8 12.3 2.6 2.6L16 9.5" />
    </Svg>
  );
}

export function IconeTelephone({ taille = 19 }: { readonly taille?: number }) {
  return (
    <Svg taille={taille}>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M12 18.2h.01" />
    </Svg>
  );
}

export function IconeOrdinateur({ taille = 19 }: { readonly taille?: number }) {
  return (
    <Svg taille={taille}>
      <rect x="2.5" y="4" width="19" height="12.5" rx="2.5" />
      <path d="M8.5 20.5h7" />
    </Svg>
  );
}

export function IconeSortie({ taille = 22 }: { readonly taille?: number }) {
  return (
    <Svg taille={taille}>
      <path d="M10 4.5H5.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H10" />
      <path d="M15.5 8 20 12l-4.5 4M20 12H9" />
    </Svg>
  );
}

export function IconeRafraichir({ taille = 16 }: { readonly taille?: number }) {
  return (
    <Svg taille={taille}>
      <path d="M20 5.5v5h-5" />
      <path d="M19.4 14a7.7 7.7 0 1 1-1.6-7.6L20 8.6" />
    </Svg>
  );
}

export function IconeRetour({ taille = 18 }: { readonly taille?: number }) {
  return (
    <Svg taille={taille}>
      <path d="M14.5 5 8 12l6.5 7" />
    </Svg>
  );
}

/** Le triangle d'alerte de l'état d'erreur — distinct du cercle des messages. */
export function IconeAlerteTriangle({ taille = 22 }: { readonly taille?: number }) {
  return (
    <Svg taille={taille}>
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
      <path d="M12 9v4M12 17h.01" />
    </Svg>
  );
}
