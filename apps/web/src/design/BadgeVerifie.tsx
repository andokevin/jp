/**
 * Le badge « Boutique vérifiée » — F0.7, rendu web
 *
 * Le même badge que sur mobile, lu dans la même primitive (`verifiedBadge` de
 * `@jp/ui`) et les mêmes libellés : seul le rendu change. Sur le web, la
 * feuille du bas devient une **fenêtre ancrée sous le badge** — maquette
 * Stitch retenue « Page A, variante 1 » : un écran de bureau n'a pas de bas
 * d'écran sous le pouce.
 *
 * Absent quand la boutique n'est pas vérifiée : c'est l'appelant qui ne le
 * pose pas, et rien ne prend sa place *(fonctionnel §2)*.
 *
 * **Il ne passe jamais à la ligne** *(RG-7)* : `white-space: nowrap` et
 * `flex-shrink: 0` dans `badge.css`. Le nom de boutique voisin porte
 * `.jp-nom-tronque` et cède la place.
 */
import { useEffect, useId, useState } from 'react';
import { SHIELD_CHECK_ICON, verifiedBadge, type VerifiedBadgeSize } from '@jp/ui';
import { VERIFICATION_LABELS, type ScreenLanguage } from '@jp/identite';

import './badge.css';

function Bouclier({ taille, couleur }: { readonly taille: number; readonly couleur: string }) {
  return (
    <svg
      width={taille}
      height={taille}
      viewBox={SHIELD_CHECK_ICON.viewBox}
      aria-hidden="true"
      focusable="false"
    >
      {SHIELD_CHECK_ICON.paths.map((d) => (
        <path
          key={d}
          d={d}
          stroke={couleur}
          strokeWidth={SHIELD_CHECK_ICON.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ))}
    </svg>
  );
}

export function BadgeVerifie({
  taille,
  langue,
  ouvertAuDepart = false,
}: {
  readonly taille: VerifiedBadgeSize;
  readonly langue: ScreenLanguage;
  /** Pour l'aperçu et les tests : la fenêtre est fermée d'ordinaire. */
  readonly ouvertAuDepart?: boolean;
}) {
  const [ouvert, setOuvert] = useState(ouvertAuDepart);
  const idFenetre = useId();
  const t = VERIFICATION_LABELS[langue];
  const d = verifiedBadge(taille, t.verifiedBadge);

  // Échap ferme la fenêtre, comme partout ailleurs sur le web.
  useEffect(() => {
    if (!ouvert) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOuvert(false);
    };
    document.addEventListener('keydown', surTouche);
    return () => document.removeEventListener('keydown', surTouche);
  }, [ouvert]);

  return (
    <span className="jp-badge-ancre">
      <button
        type="button"
        className={`jp-badge jp-badge--${taille}`}
        aria-expanded={ouvert}
        aria-controls={idFenetre}
        onClick={() => setOuvert((o) => !o)}
        style={{ minHeight: d.minTouchTarget }}
      >
        {/*
         * Deux boîtes : le bouton fait 48 px de haut (la cible du doigt et du
         * pointeur), la pastille dedans reste fine. Peindre le bouton lui-même
         * donnerait une barre violette de 48 px.
         */}
        <span
          className="jp-badge-pastille"
          style={{
            background: d.background,
            color: d.textColor,
            fontSize: d.typography.size,
            lineHeight: `${d.typography.lineHeight}px`,
            paddingInline: d.paddingH,
          }}
        >
          <Bouclier taille={d.iconSize} couleur={d.textColor} />
          <span>{t.verifiedBadge}</span>
        </span>
      </button>

      {ouvert ? (
        <span
          id={idFenetre}
          role="dialog"
          aria-labelledby={`${idFenetre}-titre`}
          className="jp-badge-fenetre"
        >
          <span className="jp-badge-fenetre-icone">
            <Bouclier taille={24} couleur={d.background} />
          </span>
          <strong id={`${idFenetre}-titre`} className="jp-badge-fenetre-titre">
            {t.badgeSheetTitle}
          </strong>
          <span className="jp-badge-fenetre-corps">{t.badgeSheetBody}</span>
          <button
            type="button"
            className="jp-badge-fenetre-bouton"
            onClick={() => setOuvert(false)}
          >
            {t.badgeSheetButton}
          </button>
        </span>
      ) : null}
    </span>
  );
}
