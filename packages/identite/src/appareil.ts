/**
 * Le libellé que l'appareil se donne — F0.2, RG-6
 *
 * **Il est fourni par l'appareil, donc il n'est pas fiable.** Le vrai risque
 * n'est pas l'injection — React et React Native échappent déjà — c'est
 * **l'usurpation d'affichage** : un appareil nommé « Session officielle JP —
 * ne pas supprimer » trompe la personne qui lit la liste. D'où deux règles qui
 * se complètent :
 *
 *   · ici, le NETTOYAGE — bornage à 64 caractères et rejet des caractères de
 *     format, U+202E en tête, qui inverse le sens de lecture ;
 *   · à l'écran, le CADRAGE — le libellé est rendu comme du contenu, entre
 *     guillemets, et **jamais interpolé dans un message traduit** *(D6)*.
 *
 * La validation elle-même n'est pas réécrite : elle vient de `auth.deviceLabel`,
 * le même schéma que le serveur applique à l'en-tête `X-Device-Label`. Deux
 * validations écrites séparément finiraient par diverger, et la divergence
 * tomberait du côté permissif.
 */
import { auth } from '@jp/contracts';

/** Le dernier recours, quand rien de lisible ne se dégage. */
export const APPAREIL_INCONNU = 'Appareil inconnu';

/**
 * Rend un libellé acceptable par le serveur, ou le repli.
 *
 * Tronque AVANT de valider : un nom de 500 caractères est un cas réel — un
 * téléphone dont le nom a été renommé par son propriétaire — et le refuser
 * entièrement priverait la ligne de son seul élément distinctif.
 */
export function libelleValide(brut: string | null | undefined): string {
  if (!brut) return APPAREIL_INCONNU;
  const tronque = brut.trim().slice(0, auth.DEVICE_LABEL_MAX_LENGTH);
  const parse = auth.deviceLabel.safeParse(tronque);
  return parse.success ? parse.data : APPAREIL_INCONNU;
}

/**
 * Un libellé grossier tiré d'un `User-Agent` — la version navigateur.
 *
 * **Grossier est le mot juste, et c'est voulu.** On cherche « Navigateur
 * Chrome », pas une empreinte : une chaîne plus précise servirait à
 * reconnaître la personne, pas à reconnaître son appareil, et c'est exactement
 * ce que RG-7 refuse pour l'adresse IP.
 *
 * L'ordre des tests n'est pas décoratif : Edge et Opera annoncent tous deux
 * « Chrome » dans leur `User-Agent`, et Chrome annonce « Safari ». Le plus
 * spécifique d'abord, sinon tout le monde s'appelle Chrome.
 */
export function libelleDepuisUserAgent(ua: string | null | undefined): string {
  if (!ua) return APPAREIL_INCONNU;
  const familles: readonly (readonly [RegExp, string])[] = [
    [/\bEdgA?\//, 'Edge'],
    [/\bOPR\/|\bOpera\//, 'Opera'],
    [/\bFirefox\//, 'Firefox'],
    [/\bSamsungBrowser\//, 'Samsung Internet'],
    [/\bChrome\//, 'Chrome'],
    [/\bSafari\//, 'Safari'],
  ];
  const trouvee = familles.find(([motif]) => motif.test(ua));
  return trouvee ? libelleValide(`Navigateur ${trouvee[1]}`) : APPAREIL_INCONNU;
}
