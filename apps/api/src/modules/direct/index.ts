/**
 * Module direct — la vente en direct (épique 2)
 *
 * Règles : R-D · Dépend de : catalogue, fidelite, identite
 *
 * V2-4a — la machine à états, l'article à l'écran, le chat et le bilan ; la
 * vidéo passe par `PrestataireVideo` (factice tant que le prestataire n'est
 * pas choisi). « Je prends » est la réservation de F1.10, origine `direct`.
 *
 * **La façade du module.** Les autres modules importent d'ici.
 */

export { service } from './service.js';
export { routes } from './routes.js';
export { ERREURS } from './erreurs.js';
export type { CodeErreur } from './erreurs.js';
export { EMIS, CONSOMMES } from './events.js';
export { prestataireFactice, type PrestataireVideo } from './video.js';
