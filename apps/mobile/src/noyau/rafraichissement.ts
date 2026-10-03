/**
 * La rotation, côté appareil — F0.2
 *
 * `ClientApi` sait QUAND faire tourner le jeton ; ce fichier sait OÙ dorment
 * les secrets. La séparation n'est pas décorative : le client vit dans
 * `@jp/identite` et ne doit rien connaître du trousseau, que `apps/web` n'a
 * pas.
 *
 * **Trois issues, et deux d'entre elles ne doivent SURTOUT pas effacer les
 * secrets** *(spéc fonctionnelle §5.10)* :
 *
 *   · le réseau est coupé → on relève l'erreur telle quelle. Une panne qui
 *     déconnecterait l'utilisatrice serait une panne aggravée ;
 *   · le serveur refuse pour une raison passagère — débit dépassé, 500 — →
 *     même chose : la session est peut-être parfaitement valide ;
 *   · le serveur refuse le SECRET (401) → là, et là seulement, la session est
 *     morte : on efface, et on dit lequel des deux motifs s'applique.
 */
import { CODES, codeDe, Offline, SessionRevoquee, type IdentityClient } from '@jp/identite';
import type { JetonEnCours } from '@jp/identite';

import { CLES, type Magasin } from './magasin.js';
import { fermerSession, ouvrirSession, secretsDepuisReponse } from './session.js';

export interface OptionsRafraichissement {
  readonly client: Pick<IdentityClient, 'refresh'>;
  /** Le trousseau : on y lit le jeton long, on y range le couple suivant. */
  readonly magasin: Magasin;
  /**
   * Appelé après une rotation réussie, avec le jeton d'accès neuf.
   *
   * C'est par là que le jeton en mémoire — celui que `ClientApi` lit à chaque
   * requête — est mis à jour. Sans ce rappel, le trousseau serait à jour et
   * l'application continuerait de présenter l'ancien jeton jusqu'au prochain
   * lancement.
   */
  readonly surRotation?: (jeton: JetonEnCours) => void;
}

/**
 * Fabrique la fonction que `ClientApi` appellera sur 401.
 *
 * Elle rend `null` quand il n'y a **rien à faire tourner** — aucun jeton long
 * rangé, ce qui est le cas d'une session ouverte par un serveur qui n'en émet
 * pas encore. Le client en déduit une session périmée, ce qui est exact.
 */
export function creerRafraichissement(
  options: OptionsRafraichissement,
): () => Promise<JetonEnCours | null> {
  return async () => {
    const jetonLong = await options.magasin.lire(CLES.refreshToken);
    if (!jetonLong) return null;

    try {
      const reponse = await options.client.refresh(jetonLong);
      await ouvrirSession(secretsDepuisReponse(reponse), options.magasin);
      const jeton: JetonEnCours = { token: reponse.token, expiresAt: reponse.expiresAt };
      options.surRotation?.(jeton);
      return jeton;
    } catch (erreur) {
      // Une coupure n'est pas un refus : la requête n'est jamais partie.
      if (erreur instanceof Offline) throw erreur;

      const code = codeDe(erreur);
      if (code === CODES.rejeuDetecte) {
        await fermerSession(options.magasin);
        throw new SessionRevoquee('reutilisation');
      }
      if (code === CODES.nonAuthentifie) {
        await fermerSession(options.magasin);
        throw new SessionRevoquee('perimee');
      }

      // Débit dépassé, panne serveur, réponse illisible : on ne sait pas si la
      // session est morte, donc on ne la tue pas. Le prochain appel réessaiera.
      throw erreur;
    }
  };
}
