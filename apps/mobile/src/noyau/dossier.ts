/**
 * F0.3 — le dernier dossier de récupération, rangé sur l'appareil (design §3)
 * pour le suivre sans avoir noté son numéro. Magasin ordinaire : le numéro
 * sert à SUIVRE ; l'action qui compte exige un code reçu à la nouvelle adresse.
 */
import { recovery } from '@jp/contracts';

import { CLES, type Magasin } from './magasin.js';

export interface DossierRange {
  readonly numero: string;
  readonly nouvelleAdresse: string;
}

export async function lireDossier(magasin: Magasin): Promise<DossierRange | null> {
  try {
    const brut: unknown = JSON.parse((await magasin.lire(CLES.recuperationDossier)) ?? 'null');
    if (brut === null || typeof brut !== 'object') return null;
    const { numero, nouvelleAdresse } = brut as Record<string, unknown>;
    if (!recovery.recoveryNumber.safeParse(numero).success) return null;
    return typeof nouvelleAdresse === 'string'
      ? { numero: numero as string, nouvelleAdresse }
      : null;
  } catch {
    return null;
  }
}

export async function rangerDossier(magasin: Magasin, d: DossierRange): Promise<void> {
  await magasin.ecrire(CLES.recuperationDossier, JSON.stringify(d));
}

export async function oublierDossier(magasin: Magasin): Promise<void> {
  await magasin.effacer(CLES.recuperationDossier);
}
