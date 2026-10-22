/**
 * `crypto.randomUUID` sur le téléphone.
 *
 * Les clés d'idempotence (RB10) sont tirées par `crypto.randomUUID()` dans
 * tous les clients, partagés avec le web où cette fonction existe. React
 * Native n'a pas d'objet `crypto` global : l'appel levait avant même le
 * `fetch`, et le client d'identité, qui tirait sa clé dans son `try`,
 * affichait « pas de connexion » sans qu'aucune requête parte.
 *
 * La fonction est pure (l'implémentation est passée en paramètre) pour être
 * testée sans le module natif ; `crypto-appareil.ts` la branche sur
 * `expo-crypto`.
 */

type TirerOctets = <T extends ArrayBufferView | null>(tableau: T) => T;

export interface ImplementationCrypto {
  readonly randomUUID: () => string;
  readonly getRandomValues: TirerOctets;
}

/** La part de `crypto` dont l'application a besoin — ce que l'objet global porte, ou non. */
export interface CryptoPartiel {
  randomUUID?: () => string;
  getRandomValues?: TirerOctets;
}

/** Pose ce qui manque sur `cible.crypto`, sans rien remplacer de ce qui existe. */
export function completerCrypto(
  cible: { crypto?: CryptoPartiel },
  impl: ImplementationCrypto,
): void {
  const actuel = cible.crypto ?? {};
  if (typeof actuel.randomUUID === 'function' && typeof actuel.getRandomValues === 'function') {
    return;
  }
  cible.crypto = {
    ...actuel,
    randomUUID: actuel.randomUUID ?? impl.randomUUID,
    getRandomValues: actuel.getRandomValues ?? impl.getRandomValues,
  };
}
