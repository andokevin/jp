/**
 * V2-4a — l'interface vidéo du direct (CDC §7.2, F2.3)
 *
 * **Aucun appel à un prestataire ailleurs dans le code** : le module ne
 * connaît que cette interface. La première implémentation est factice — elle
 * rend des références sans flux — et permet de tout faire fonctionner (états,
 * article à l'écran, « Je prends », chat, bilan) avant le choix du
 * prestataire (V2-4b). Le changer ne touche que `main.ts`.
 */

export interface Ingest {
  /** La référence chez le prestataire, gardée en base (`ingest_ref`). */
  readonly ingestRef: string;
  /** Où le téléphone envoie (RTMPS, WHIP…) ; jamais rendu à l'acheteuse. */
  readonly ingestUrl: string | null;
  /** Où l'acheteuse regarde. */
  readonly playbackUrl: string | null;
}

export interface PrestataireVideo {
  readonly nom: string;
  /** Au démarrage : une entrée de flux pour ce direct. */
  creerIngest(liveStreamId: string): Promise<Ingest>;
  /** À l'arrêt : coupe l'entrée. Idempotent. */
  arreterIngest(ingestRef: string): Promise<void>;
}

/** En attendant le prestataire : des références, aucune vidéo. */
export const prestataireFactice: PrestataireVideo = {
  nom: 'factice',
  creerIngest: (id) =>
    Promise.resolve({ ingestRef: `factice:${id}`, ingestUrl: null, playbackUrl: null }),
  arreterIngest: () => Promise.resolve(),
};
