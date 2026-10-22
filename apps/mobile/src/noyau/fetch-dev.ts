/**
 * En développement : `fetch`, mais un échec réseau est écrit dans le terminal
 * d'Expo avec l'adresse et la raison exacte, avant d'être relancé tel quel.
 *
 * Sans lui, l'écran ne dit que « pas de connexion » : le client d'identité
 * transforme toute erreur réseau en `Offline`, et la raison (adresse fausse,
 * certificat, délai) se perd. Branché par `useAuthOtp` quand `__DEV__`.
 */
export const fetchDev: typeof fetch = async (entree, init) => {
  try {
    return await fetch(entree, init);
  } catch (e) {
    const url =
      typeof entree === 'string' ? entree : entree instanceof URL ? entree.href : entree.url;
    console.warn('[dev] requête impossible :', url, '—', e instanceof Error ? e.message : e);
    throw e;
  }
};
