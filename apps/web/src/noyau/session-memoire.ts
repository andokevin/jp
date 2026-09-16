/**
 * La session web — en mémoire, et seulement en mémoire
 *
 * ⚠️ **Décision de ce sprint, à rouvrir quand le serveur saura poser un
 * cookie.** La spécification technique tranche que le jeton de rafraîchissement
 * du web doit vivre dans un cookie `HttpOnly; Secure; SameSite=Lax`
 * *(décision D7)* : `localStorage` serait lisible par n'importe quelle
 * injection de script, et un jeton de 90 jours volé par un `<script>` tiers est
 * une prise de compte.
 *
 * Or ce cookie n'existe pas encore : `POST /identite/rafraichir` lit le jeton
 * dans le CORPS *(règle T-1)*, et rien côté serveur n'émet de `Set-Cookie`. Le
 * poser demanderait une évolution de `apps/api`, qui n'est pas de ce sprint.
 *
 * **Ce qu'on fait donc, et ce qu'on refuse de faire :**
 *
 *   · on garde les deux jetons en mémoire, le temps de l'onglet. La rotation
 *     fonctionne, l'écran des appareils fonctionne, rien n'est écrit nulle
 *     part ;
 *   · on ne persiste RIEN. Recharger la page déconnecte — ce qui est déjà le
 *     comportement actuel du web, puisque `LoginScreen` ne rangeait la session
 *     nulle part. Aucune régression, donc, et surtout aucun secret long posé
 *     dans un stockage lisible par script en attendant mieux.
 *
 * Le jour où le cookie arrive, ce fichier disparaît : le navigateur portera le
 * jeton tout seul, et `rafraichir` n'aura plus rien à lire ici.
 */
import { SessionRevoquee, CODES, codeDe, Offline } from '@jp/identite';
import type { IdentityClient, JetonEnCours } from '@jp/identite';

export interface SessionMemoire {
  /** Ce que `ClientApi` lit à chaque requête. */
  readonly jeton: () => JetonEnCours | null;
  /** Ce que `ClientApi` appelle sur 401. */
  readonly rafraichir: () => Promise<JetonEnCours | null>;
  readonly ouvrir: (reponse: {
    readonly token: string;
    readonly expiresAt: number;
    readonly jetonRafraichissement?: string | undefined;
  }) => void;
  readonly fermer: () => void;
}

export function creerSessionMemoire(client: Pick<IdentityClient, 'refresh'>): SessionMemoire {
  let acces: JetonEnCours | null = null;
  let rafraichissement: string | null = null;

  return {
    jeton: () => acces,

    ouvrir: (reponse) => {
      acces = { token: reponse.token, expiresAt: reponse.expiresAt };
      rafraichissement = reponse.jetonRafraichissement ?? null;
    },

    fermer: () => {
      acces = null;
      rafraichissement = null;
    },

    rafraichir: async () => {
      if (!rafraichissement) return null;
      try {
        const r = await client.refresh(rafraichissement);
        acces = { token: r.token, expiresAt: r.expiresAt };
        rafraichissement = r.jetonRafraichissement;
        return acces;
      } catch (erreur) {
        // Une coupure n'est pas un refus : la requête n'est jamais partie, et
        // la session est peut-être parfaitement valide.
        if (erreur instanceof Offline) throw erreur;

        const code = codeDe(erreur);
        if (code === CODES.rejeuDetecte) {
          acces = null;
          rafraichissement = null;
          throw new SessionRevoquee('reutilisation');
        }
        if (code === CODES.nonAuthentifie) {
          acces = null;
          rafraichissement = null;
          throw new SessionRevoquee('perimee');
        }

        // Débit dépassé, panne serveur : on ne sait pas si la session est
        // morte, donc on ne la tue pas.
        throw erreur;
      }
    },
  };
}
