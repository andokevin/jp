/**
 * En développement : chaque requête de l'application qui échoue est écrite
 * dans le terminal d'Expo, avec sa méthode, son adresse et sa raison.
 *
 * Sans lui, l'écran ne dit que « pas de connexion » : chaque client (identité,
 * catalogue, panier, achat…) transforme toute erreur réseau en `Offline`, et
 * la raison (adresse fausse, certificat, délai) se perd. On enveloppe le
 * `fetch` global une fois, au chargement de `app/_layout.tsx`, avant
 * qu'aucun client ne soit construit : tous le lisent par
 * `globalThis.fetch.bind(globalThis)`, aucun n'a à changer.
 */

type Ecrire = (...morceaux: unknown[]) => void;

function adresse(entree: RequestInfo | URL): string {
  if (typeof entree === 'string') return entree;
  return entree instanceof URL ? entree.href : entree.url;
}

/** `original`, mais un échec réseau ou une réponse en erreur est écrit avant d'être rendu tel quel. */
export function envelopperFetch(
  original: typeof fetch,
  ecrire: Ecrire = console.warn,
): typeof fetch {
  return async (entree, init) => {
    const methode = init?.method ?? 'GET';
    try {
      const reponse = await original(entree, init);
      if (!reponse.ok) ecrire('[dev] réponse', reponse.status, ':', methode, adresse(entree));
      return reponse;
    } catch (e) {
      ecrire(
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
}
