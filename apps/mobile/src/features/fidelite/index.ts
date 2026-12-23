/**
 * Mobile — fidélité (V2-11 : F7.18, F7.6, F7.5, F7.19)
 *
 * Côté boutique : « Mes clientes », la fiche, la note privée, « Mes
 * paliers ». Côté acheteuse : le bandeau « Vous êtes cliente Or » sur la
 * vitrine (`useMonPalier`, `BandeauPalier`).
 */
export const DOMAINE = 'fidelite' as const;

export { ClientFidelite } from './api.js';
export { LIBELLES_FIDELITE, type LibellesFidelite } from './libelles.js';
export { useClientes, type UseClientes } from './hooks/useClientes.js';
export { useFicheCliente, type UseFicheCliente } from './hooks/useFicheCliente.js';
export { usePaliers, type UsePaliers } from './hooks/usePaliers.js';
export { useMonPalier } from './hooks/useMonPalier.js';
export { EcranClientes } from './ecrans/EcranClientes.js';
export { EcranFicheCliente } from './ecrans/EcranFicheCliente.js';
export { EcranPaliers } from './ecrans/EcranPaliers.js';
export { BandeauPalier } from './composants/BandeauPalier.js';
export { INACTIVES_JOURS, texteProgression } from './vue.js';
