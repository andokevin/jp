/**
 * F0.6 natif — les promesses faites au terrain, vérifiées
 *
 * Trois choses que l'œil ne voit pas en revue de code : un ton qui passe sous
 * 4,5:1, une cible tactile qu'on resserre « juste un peu », et un lien profond
 * qui ne mène plus nulle part parce qu'une route a été renommée. Les trois
 * cassent en silence, et les deux premières ne cassent que sur l'appareil de
 * quelqu'un d'autre, en plein soleil.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { contrast, MIN_CONTRAST, MIN_TAP_TARGET } from '@jp/ui';
import { APP_DEEP_LINK } from '@jp/identite';

import { PALETTE } from '../../composants/theme.js';
import { CIBLE, TONS, VIGNETTE, VOILE } from './theme.js';

describe('F0.6 natif — les tons', () => {
  it.each([
    ['preuve — le violet du dossier en cours', TONS.preuve],
    ['alerte — le refus', TONS.alerte],
    ['succès — la boutique vérifiée', TONS.succes],
    ['neutre — le hors ligne', TONS.neutre],
  ])('%s se lit sur le fond blanc', (_nom, ton) => {
    expect(contrast(ton, PALETTE.fond)).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it('le badge « Boutique vérifiée » se lit en inversé', () => {
    // Le badge est un aplat violet avec du texte blanc : c'est le seul endroit
    // où le ton sert de FOND, et le contraste s'y calcule dans l'autre sens.
    expect(contrast(PALETTE.texteInverse, TONS.preuve)).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it('n’emprunte JAMAIS la couleur d’action — D-22', () => {
    // Le framboise appartient à ce sur quoi on appuie. Un ton qui le rendrait
    // ferait un badge « vérifiée » framboise, c'est-à-dire une preuve qui
    // ressemble à un bouton.
    for (const [nom, ton] of Object.entries(TONS)) {
      expect(ton, nom).not.toBe(PALETTE.action);
    }
  });

  it('le voile des vignettes reste un voile', () => {
    // `1A` sur 255 ≈ 10 %. Au-delà d'un quart, la surface prend le pas sur le
    // titre qu'elle annonce — et le test ne dirait rien si le voile devenait
    // un aplat, puisque le contraste du texte, lui, ne changerait pas.
    expect(parseInt(VOILE, 16) / 255).toBeLessThan(0.25);
  });
});

describe('F0.6 natif — les cibles tactiles', () => {
  it('la cible vient du design system, elle n’est pas réécrite en dur', () => {
    expect(CIBLE).toBe(MIN_TAP_TARGET);
  });

  it('la vignette de statut ne descend pas sous une cible', () => {
    // Elle n'est pas touchable, mais elle porte l'information principale de
    // l'écran : plus petite qu'un doigt, elle cesse d'être lisible de loin.
    expect(VIGNETTE).toBeGreaterThanOrEqual(MIN_TAP_TARGET);
  });
});

describe('F0.6 — le lien profond du retour web', () => {
  it('pointe vers une route qui existe vraiment', () => {
    // La page web de retour porte ce lien en dur dans son bouton. Renommer la
    // route sans toucher au lien donnerait un bouton qui ouvre l'application
    // sur l'accueil — et personne ne s'en apercevrait avant la recette.
    const chemin = APP_DEEP_LINK.replace('jp://', '');
    const route = fileURLToPath(new URL(`../../../app/${chemin}.tsx`, import.meta.url));
    expect(existsSync(route), `route absente : app/${chemin}.tsx`).toBe(true);
  });

  it('n’a pas de paramètre — sinon `analyserLien` le prendrait pour une vitrine', () => {
    // `LIENS_PROFONDS` découpe sur le dernier « / » : un gabarit
    // `jp://verification/:id` aurait pour préfixe `jp://verification/`, mais un
    // lien SANS paramètre rangé dans cette table aurait pour préfixe `jp://`,
    // et avalerait alors tous les autres liens profonds. D'où sa place ici,
    // hors de la table.
    expect(APP_DEEP_LINK.split('/').filter(Boolean)).toHaveLength(2);
  });
});
