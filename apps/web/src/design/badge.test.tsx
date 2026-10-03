/**
 * Le badge « Boutique vérifiée », rendu pour de vrai — F0.7
 *
 * `renderToStaticMarkup`, comme la page de retour de F0.6 : ce qu'on vérifie
 * est le HTML que le navigateur recevra.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { COLORS } from '@jp/ui';
import { VERIFICATION_LABELS } from '@jp/identite';

import { BadgeVerifie } from './BadgeVerifie.js';

const TAILLES = ['small', 'medium', 'large'] as const;

/** React sérialise les couleurs telles qu'on les lui donne : en hexadécimal. */
const violet = COLORS.identity.toLowerCase();

describe('F0.7 — le badge web', () => {
  it('est violet à toutes les tailles, jamais framboise (R-Z2)', () => {
    for (const taille of TAILLES) {
      const html = renderToStaticMarkup(<BadgeVerifie taille={taille} langue="fr" />).toLowerCase();
      expect(html, taille).toContain(`background:${violet}`);
      expect(html, taille).not.toContain(`background:${COLORS.action.toLowerCase()}`);
    }
  });

  it('porte le libellé de la langue de l’écran', () => {
    expect(renderToStaticMarkup(<BadgeVerifie taille="small" langue="fr" />)).toContain(
      'Boutique vérifiée',
    );
    expect(renderToStaticMarkup(<BadgeVerifie taille="small" langue="mg" />)).toContain(
      'Mpivarotra azo antoka',
    );
  });

  it('est un vrai bouton, d’au moins 48 px de haut', () => {
    const html = renderToStaticMarkup(<BadgeVerifie taille="small" langue="fr" />);
    expect(html).toContain('<button type="button"');
    expect(html).toContain('min-height:48px');
  });

  it('la fenêtre est fermée au départ, et annoncée comme telle', () => {
    const html = renderToStaticMarkup(<BadgeVerifie taille="medium" langue="fr" />);
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('role="dialog"');
  });

  it('ouverte, elle dit exactement ce qui a été vérifié — en FR comme en MG', () => {
    for (const langue of ['fr', 'mg'] as const) {
      const html = renderToStaticMarkup(
        <BadgeVerifie taille="large" langue={langue} ouvertAuDepart />,
      );
      const t = VERIFICATION_LABELS[langue];
      expect(html, langue).toContain('role="dialog"');
      expect(html, langue).toContain('aria-expanded="true"');
      expect(html, langue).toContain(t.badgeSheetBody);
      expect(html, langue).toContain(t.badgeSheetButton);
    }
  });

  it('ne promet rien sur le compte Mobile Money (DP-17, critère 4)', () => {
    for (const langue of ['fr', 'mg'] as const) {
      const html = renderToStaticMarkup(
        <BadgeVerifie taille="large" langue={langue} ouvertAuDepart />,
      ).toLowerCase();
      expect(html, langue).not.toMatch(/mobile\s*money|mvola|séquestre|escrow|registre/);
    }
  });
});
