/** V2-8 — le partage côté écran, sans React Native. */
import { describe, expect, it } from 'vitest';

import { destinations, message } from './vue.js';

describe('destinations', () => {
  const url = 'https://jp.mg/p/abcd2345';
  it('WhatsApp : l’application, puis wa.me ; le message porte le titre puis le lien', () => {
    const [app, web] = destinations('whatsapp', 'Robe wax — 50 000 Ar', url);
    expect(app).toMatch(/^whatsapp:\/\/send\?text=/);
    expect(web).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(decodeURIComponent(app!.split('text=')[1]!)).toBe(`Robe wax — 50 000 Ar\n${url}`);
  });

  it('Messenger et Facebook partagent le lien ; « autre » passe par la feuille du téléphone', () => {
    expect(destinations('messenger', 't', url)[0]).toBe(
      `fb-messenger://share/?link=${encodeURIComponent(url)}`,
    );
    expect(destinations('facebook', 't', url)[0]).toContain('facebook.com/sharer');
    expect(destinations('autre', 't', url)).toEqual([]);
    expect(message('t', url)).toBe(`t\n${url}`);
  });
});
