/**
 * F0.14 (RD-6) — le décompte d'un refus de débit, rangé sur l'appareil
 *
 * Un horodatage ABSOLU, comparé à l'horloge au retour : une durée rangée
 * (« 40 s ») ne voudrait plus rien dire après une heure d'application fermée.
 * Magasin ordinaire : ce n'est pas un secret.
 */
import type { ResendDeadlineStore } from '@jp/identite';

import { CLES, type Magasin } from './magasin.js';

export function echeanceRenvoi(magasin: Magasin): ResendDeadlineStore {
  return {
    async read(email) {
      try {
        const brut: unknown = JSON.parse((await magasin.lire(CLES.otpRenvoi)) ?? 'null');
        if (brut === null || typeof brut !== 'object') return null;
        const { email: e, at } = brut as { email?: unknown; at?: unknown };
        // Une autre adresse n'hérite pas du décompte de la précédente.
        if (typeof e !== 'string' || e !== email.trim().toLowerCase()) return null;
        return typeof at === 'number' && Number.isFinite(at) ? at : null;
      } catch {
        return null;
      }
    },
    async write(email, at) {
      await magasin.ecrire(
        CLES.otpRenvoi,
        JSON.stringify({ email: email.trim().toLowerCase(), at }),
      );
    },
  };
}
