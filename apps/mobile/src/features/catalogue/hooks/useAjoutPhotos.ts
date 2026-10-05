/**
 * Choisir ou prendre des photos, recadrées sur le téléphone — F1.1 (RA-5)
 *
 * La galerie (plusieurs à la fois) ou l'appareil photo, puis, pour chaque
 * image : le carré centré, 1080 de côté, JPEG 80 %. Une photo de 4 Mo devient
 * ~200 Ko AVANT de toucher le réseau.
 */
import { useCallback } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { COTE_ENVOI, recadrage } from '../formulaire.js';

async function preparer(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const rendu = await ImageManipulator.manipulate(asset.uri)
    .crop(recadrage(asset.width, asset.height))
    .resize({ width: COTE_ENVOI, height: COTE_ENVOI })
    .renderAsync();
  const sortie = await rendu.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return sortie.uri;
}

export function useAjoutPhotos(surPhoto: (apercu: string) => void) {
  /** La galerie, `limite` photos au plus. */
  const choisir = useCallback(
    async (limite: number) => {
      if (limite <= 0) return;
      const droit = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!droit.granted) return;
      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: limite > 1,
        selectionLimit: limite,
        quality: 1,
      });
      if (r.canceled) return;
      for (const asset of r.assets.slice(0, limite)) surPhoto(await preparer(asset));
    },
    [surPhoto],
  );

  /** L'appareil photo, une photo. */
  const photographier = useCallback(async () => {
    const droit = await ImagePicker.requestCameraPermissionsAsync();
    if (!droit.granted) return;
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
    if (r.canceled || !r.assets[0]) return;
    surPhoto(await preparer(r.assets[0]));
  }, [surPhoto]);

  return { choisir, photographier };
}
