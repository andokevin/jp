/**
 * En développement : chaque requête de l'application est écrite dans le
 * terminal d'Expo — au départ, puis à l'arrivée avec son statut, ou en échec
 * avec sa raison.
 *
 * Sans lui, l'écran ne dit que « pas de connexion » : chaque client (identité,
 * catalogue, panier, achat…) transforme toute erreur réseau en `Offline`, et
 * la raison (adresse fausse, certificat, délai) se perd. On enveloppe le
 * `fetch` global une fois, au chargement de `app/_layout.tsx`, avant
 * qu'aucun client ne soit construit : tous le lisent par
 * `globalThis.fetch.bind(globalThis)`, aucun n'a à changer.
 */

type Ecrire = (...morceaux: unknown[]) => void;

/** Où écrire : `info` pour le trafic normal, `alerte` pour un échec ou une erreur. */
export interface Journal {
  readonly info: Ecrire;
  readonly alerte: Ecrire;
}

// `warn` pour les deux : la seule sortie que le lint permet, et que Metro recopie
// dans le terminal. Les bulles à l'écran sont coupées dans `app/_layout.tsx`.
const CONSOLE: Journal = { info: console.warn, alerte: console.warn };

function adresse(entree: RequestInfo | URL): string {
  if (typeof entree === 'string') return entree;
  return entree instanceof URL ? entree.href : entree.url;
}

/**
 * `original`, mais chaque requête est écrite au départ et à l'arrivée. Une
 * requête écrite au départ et jamais à l'arrivée est une requête qui pend ;
 * aucune ligne du tout, une requête jamais partie.
 */
export function envelopperFetch(original: typeof fetch, journal: Journal = CONSOLE): typeof fetch {
  return async (entree, init) => {
    const methode = init?.method ?? 'GET';
    journal.info('[dev] →', methode, adresse(entree));
    try {
      const reponse = await original(entree, init);
      const ecrire = reponse.ok ? journal.info : journal.alerte;
      ecrire('[dev] ←', reponse.status, methode, adresse(entree));
      return reponse;
    } catch (e) {
      journal.alerte(
        '[dev] requête impossible :',
        methode,
        adresse(entree),
        '—',
        e instanceof Error ? e.message : e,
      );
      throw e;
    }
  };
}

let branche = false;

/** Une seule fois, même si le module est rechargé à chaud. */
export function brancherDiagnosticReseau(): void {
  if (branche) return;
  branche = true;
  globalThis.fetch = envelopperFetch(globalThis.fetch.bind(globalThis));
  console.warn('[dev] diagnostic réseau branché');
}
