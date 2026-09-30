/**
 * Mobile — achat (F1.10, puis F1.15)
 *
 * Partagé par le direct et le catalogue : la réservation, son minuteur, sa
 * file. Aucun état de direct ici.
 */

export const DOMAINE = 'achat' as const;

export { ClientReservation } from './api.js';
export { LIBELLES_ACHAT, annonce, texteFile, type LibellesAchat } from './libelles.js';
export { SuiviReponses, delaiAvantRelecture } from './suivi.js';
export { MinuteurReservation } from './composants/MinuteurReservation.js';
export { CarteExpiree, CarteFile } from './composants/CartesReservation.js';
export { useMinuteur } from './hooks/useMinuteur.js';
export { useReservation } from './hooks/useReservation.js';
export * as feuille from './feuille.js';
