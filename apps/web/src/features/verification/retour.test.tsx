/**
 * La page de retour, rendue pour de vrai — F0.6
 *
 * `renderToStaticMarkup` plutôt qu'une bibliothèque de test : le dépôt n'en a
 * aucune, et cette page n'a ni état ni événement. Ce qu'on vérifie est
 * exactement ce que le navigateur recevra — le texte, la langue, et le lien de
 * retour vers l'application.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { APP_DEEP_LINK, VERIFICATION_LABELS } from '@jp/identite';

import { RetourVerification } from './index.js';

const rendre = (search: string, langue?: 'fr' | 'mg') =>
  renderToStaticMarkup(
    <RetourVerification search={search} {...(langue ? { initialLanguage: langue } : {})} />,
  );

describe('la page de retour de vérification', () => {
  it('annonce la réception sans jamais annoncer un verdict', () => {
    const html = rendre('?etat=recu');
    expect(html).toContain(VERIFICATION_LABELS.fr.returnReceivedTitle);
    // Le mot qui ne doit PAS y être : la page ne sait rien de la décision.
    expect(html.toLowerCase()).not.toContain('vérifiée');
    expect(html.toLowerCase()).not.toContain('approuv');
  });

  it('propose de reprendre quand le parcours a été interrompu', () => {
    const html = rendre('?etat=interrompu');
    expect(html).toContain(VERIFICATION_LABELS.fr.returnInterruptedTitle);
    expect(html).toContain(VERIFICATION_LABELS.fr.returnResumeApp);
  });

  it('dit qu’un lien inconnu n’est plus valide, et renvoie quand même vers l’application', () => {
    const html = rendre('?etat=nimporte-quoi');
    expect(html).toContain(VERIFICATION_LABELS.fr.returnInvalidTitle);
    expect(html).toContain(VERIFICATION_LABELS.fr.returnOpenApp);
  });

  it('pointe vers la route de vérification de l’application, pas vers l’accueil', () => {
    expect(rendre('')).toContain(`href="${APP_DEEP_LINK}"`);
  });

  it('rend le malgache quand on le lui demande, et le déclare dans `lang`', () => {
    const html = rendre('', 'mg');
    expect(html).toContain('lang="mg"');
    expect(html).toContain(VERIFICATION_LABELS.mg.returnReceivedTitle);
  });

  it('cache le pictogramme aux lecteurs d’écran — le titre le dit déjà', () => {
    expect(rendre('')).toContain('aria-hidden="true"');
  });
});
