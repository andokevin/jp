/** F0.14 — le décompte de renvoi survit à la fermeture (RD-6) */
import { describe, expect, it } from 'vitest';

import { CLES, type Magasin } from './magasin.js';
import { echeanceRenvoi } from './renvoi.js';

function magasin(): Magasin & { readonly contenu: Map<string, string> } {
  const contenu = new Map<string, string>();
  return {
    contenu,
    async lire(c) {
      return contenu.get(c) ?? null;
    },
    async ecrire(c, v) {
      contenu.set(c, v);
    },
    async effacer(c) {
      contenu.delete(c);
    },
  };
}

describe('F0.14 — echeanceRenvoi', () => {
  it('relit l’échéance de la même adresse, casse et espaces ignorés', async () => {
    const m = magasin();
    const e = echeanceRenvoi(m);
    await e.write(' Hanta@JP.mg', 1_000);
    expect(await e.read('hanta@jp.mg')).toBe(1_000);
  });

  it('une autre adresse n’hérite pas du décompte', async () => {
    const e = echeanceRenvoi(magasin());
    await e.write('a@jp.mg', 1_000);
    expect(await e.read('b@jp.mg')).toBeNull();
  });

  it('une valeur illisible rend null sans lever', async () => {
    const m = magasin();
    await m.ecrire(CLES.otpRenvoi, '{');
    expect(await echeanceRenvoi(m).read('a@jp.mg')).toBeNull();
  });
});
