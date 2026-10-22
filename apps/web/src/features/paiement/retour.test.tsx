/** F4.1 — la page de retour de paiement : elle ne promet rien, elle renvoie dans l'application. */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { issueDe, lienApplication, RetourPaiement } from './index.js';

const ID = '01920000-0000-7000-8000-000000000042';

describe('F4.1 — retour de paiement', () => {
  it('« succès » dit « envoyé », jamais « payée » : la relecture décide (D3)', () => {
    const html = renderToStaticMarkup(<RetourPaiement search={`?issue=succes&commande=${ID}`} />);
    expect(html).toContain('Paiement envoyé');
    expect(html.toLowerCase()).not.toContain('payée');
    expect(html).toContain(`jp://commande/${ID}`);
  });

  it('toute autre issue, ou aucune : « non abouti »', () => {
    expect(issueDe('?issue=echec')).toBe('echoue');
    expect(issueDe('')).toBe('echoue');
    expect(issueDe('?issue=SUCCES')).toBe('echoue');
  });

  it('un identifiant douteux ne passe pas dans le lien', () => {
    expect(lienApplication('?commande=../../x')).toBe('jp://');
    expect(lienApplication(`?commande=${ID}`)).toBe(`jp://commande/${ID}`);
  });

  it('en malgache', () => {
    const html = renderToStaticMarkup(
      <RetourPaiement search="?issue=succes" initialLanguage="mg" />,
    );
    expect(html).toContain('Lasa ny fandoavana');
  });
});
