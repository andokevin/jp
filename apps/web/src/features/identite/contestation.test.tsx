/** F0.15 — la page de contestation, rendue pour de vrai (comme la page de retour F0.6) */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EMAIL_CHANGE_LABELS } from '@jp/identite';

import { ContestationScreen, jetonDepuis } from './index.js';

const JETON = 'a'.repeat(43);
const rendre = (search: string) =>
  renderToStaticMarkup(
    <ContestationScreen base="" search={search} initialLanguage="fr" fetch={fetch} />,
  );

describe('F0.15 — la page de contestation', () => {
  it('lit le jeton de l’adresse, et seulement un jeton bien formé', () => {
    expect(jetonDepuis(`?jeton=${JETON}`)).toBe(JETON);
    expect(jetonDepuis('?jeton=court')).toBeNull();
    expect(jetonDepuis('')).toBeNull();
  });

  it('design §4 — à l’ouverture, un bouton : rien n’est contesté tout seul', () => {
    const html = rendre(`?jeton=${JETON}`);
    expect(html).toContain(EMAIL_CHANGE_LABELS.fr.contestTitle);
    expect(html).toContain(EMAIL_CHANGE_LABELS.fr.contestButton);
  });

  it('sans jeton lisible : le lien vers la récupération', () => {
    const html = rendre('?jeton=abc');
    expect(html).toContain(EMAIL_CHANGE_LABELS.fr.recover);
    expect(html).toContain('jp://recuperation');
  });
});
