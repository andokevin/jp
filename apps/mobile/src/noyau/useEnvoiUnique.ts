/**
 * Un seul objet créé, même si l'envoi est rejoué — F1.1 (D5, RB10)
 *
 * La clé d'idempotence est GARDÉE tant que le contenu envoyé ne change pas :
 * un appui répété après une coupure renvoie la même clé, et le serveur rend
 * le même article au lieu d'en créer un second. Un contenu modifié reçoit
 * une clé neuve — c'est une autre demande.
 */
import { useCallback, useRef } from 'react';

export function useEnvoiUnique() {
  const derniere = useRef<{ empreinte: string; cle: string } | null>(null);
  return useCallback(async <T>(contenu: unknown, envoyer: (cle: string) => Promise<T>) => {
    const empreinte = JSON.stringify(contenu);
    if (derniere.current?.empreinte !== empreinte) {
      derniere.current = { empreinte, cle: crypto.randomUUID() };
    }
    const resultat = await envoyer(derniere.current.cle);
    // Réussi : le prochain envoi, même identique, est une nouvelle demande.
    derniere.current = null;
    return resultat;
  }, []);
}
