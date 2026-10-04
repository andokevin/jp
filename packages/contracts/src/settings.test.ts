/** F0.8 — le contrat de la langue */
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '@jp/i18n';

import { APP_LANGUAGES, LanguageRequestSchema } from './settings.js';
import { verifyOtpSchema } from './auth.js';

describe('F0.8 — la langue', () => {
  it('l’interface propose mg et fr, toutes deux des langues de @jp/i18n', () => {
    expect(APP_LANGUAGES).toEqual(['mg', 'fr']);
    for (const l of APP_LANGUAGES) expect(LANGUAGES).toContain(l);
  });

  it('refuse l’anglais, une casse différente, un champ inconnu', () => {
    expect(LanguageRequestSchema.safeParse({ langue: 'mg' }).success).toBe(true);
    for (const corps of [{ langue: 'en' }, { langue: 'MG' }, {}, { langue: 'fr', x: 1 }]) {
      expect(LanguageRequestSchema.safeParse(corps).success).toBe(false);
    }
  });

  it('une inscription sans langue naît en malgache, comme la colonne en base', () => {
    expect(verifyOtpSchema.parse({ email: 'a@jp.mg', code: '123456' }).language).toBe('mg');
  });
});
