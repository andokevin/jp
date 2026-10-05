/**
 * La file d'envoi des photos, branchée sur le client — F1.1 (D2)
 *
 * La logique est dans `file-photos.ts` ; ce hook n'ajoute que l'envoi : une
 * photo à la fois, sous sa clé, lue depuis le fichier recadré du téléphone.
 */
import { useCallback, useEffect, useReducer } from 'react';

import type { ClientCatalogue } from '../api.js';
import { enCours, idsEnvoyes, prochaine, reduirePhotos, type FilePhotos } from '../file-photos.js';

export function useFilePhotos(client: ClientCatalogue) {
  const [file, envoyer] = useReducer(reduirePhotos, [] as FilePhotos);
  const suivante = prochaine(file);

  useEffect(() => {
    if (!suivante) return;
    const { cle, apercu } = suivante;
    envoyer({ type: 'demarrer', cle });
    void (async () => {
      try {
        // Le fichier local devient un `Blob` : React Native sait l'envoyer tel quel.
        const octets = await (await fetch(apercu)).blob();
        const recue = await client.televerserPhoto(octets, 'image/jpeg', cle);
        envoyer({ type: 'reussir', cle, id: recue.id });
      } catch {
        envoyer({ type: 'echouer', cle });
      }
    })();
  }, [client, suivante]);

  const ajouter = useCallback((apercu: string) => {
    envoyer({ type: 'ajouter', cle: crypto.randomUUID(), apercu });
  }, []);
  const charger = useCallback((photos: readonly { id: string; apercu: string }[]) => {
    envoyer({ type: 'charger', photos });
  }, []);

  return {
    file,
    ids: idsEnvoyes(file),
    enCours: enCours(file),
    ajouter,
    charger,
    renvoyer: (cle: string) => envoyer({ type: 'renvoyer', cle }),
    retirer: (cle: string) => envoyer({ type: 'retirer', cle }),
    premiere: (cle: string) => envoyer({ type: 'premiere', cle }),
  };
}

export type UseFilePhotos = ReturnType<typeof useFilePhotos>;
