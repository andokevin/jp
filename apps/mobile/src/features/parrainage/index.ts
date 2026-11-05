/**
 * Mobile — le parrainage (V2-9 : F7.12)
 *
 * Moi › Parrainage : mes codes (amie, boutique), mes bons, « J'ai un code ».
 * La réduction et le bon s'appliquent seuls à la commande : rien à faire au
 * panier.
 */
export const DOMAINE = 'parrainage' as const;

export { ClientParrainage } from './api.js';
export { LIBELLES_PARRAINAGE, type LibellesParrainage } from './libelles.js';
export { useParrainage, type UseParrainage, type EtatParrainage } from './hooks/useParrainage.js';
export { EcranParrainage } from './ecrans/EcranParrainage.js';
