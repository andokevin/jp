/**
 * @jp/web — les vitrines publiques — S9.2
 *
 * **Décision du 21/08/2026 — ce paquet ne sera JAMAIS un client complet.**
 *
 * L'application native est le client principal : la plupart des acheteuses sont
 * sur mobile, et le hors ligne y est vital — une acheteuse arrivée au point
 * relais sans réseau et sans son code de retrait repart sans son colis.
 *
 * `apps/web` porte donc exactement **cinq pages**, et rien d'autre : celles qui
 * doivent être partageables. Sa seule raison d'être est **l'aperçu de lien** —
 * pas la vitesse, pas un second client.
 *
 * Un lien collé dans une conversation WhatsApp sans titre ni image perd
 * l'essentiel de son intérêt à Madagascar, où le partage passe par là. C'est
 * pour ça, et uniquement pour ça, que ce paquet existe.
 *
 * **Ce qu'il ne fera pas** : panier, paiement, studio vendeur. Tout cela est
 * dans l'application. Une page publique mène à l'installation, ou ouvre
 * l'application si elle est déjà là.
 *
 * **Amendement du 06/09/2026 — l'authentification web, et elle seule.**
 * Le paquet porte désormais le parcours d'identité *(F0.1)*, dans
 * `features/identite`. La raison est la même que celle qui a fait exister ce
 * paquet : les liens partagés. Une page ouverte depuis WhatsApp qui demande
 * d'installer l'application avant même de pouvoir dire qui l'on est perd la
 * personne au premier écran.
 *
 * Cet amendement ne rouvre pas la porte : « compte » sort de la liste des
 * exclusions, panier, paiement et studio y restent. Et les cinq pages
 * partageables restent cinq — l'authentification n'en est pas une, elle ne
 * s'envoie pas dans une conversation.
 */
import { share } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';

/**
 * Revue F1.19 — les pages partageables, la locale et le rendu des balises
 * vivent dans `@jp/contracts/share.ts` : l'API rend l'aperçu aujourd'hui,
 * ce paquet le rendra quand il aura son serveur — une seule vérité. La
 * vitrine est `/b/:slug` (celle que le mobile partage), plus `/v/`.
 */
export const PAGES_PARTAGEABLES = share.PAGES_PARTAGEABLES;
export type Apercu = share.Apercu;
export const balisesApercu = share.balisesApercu;

export const LANGUE_DEFAUT: Language = DEFAULT_LANGUAGE;
