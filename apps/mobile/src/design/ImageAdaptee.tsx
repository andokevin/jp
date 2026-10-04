/**
 * L'image d'une liste — F0.9, la règle `dataSaverPolicy` appliquée
 *
 * En économie de données : le placeholder basse définition, et la version
 * nette **au toucher seulement** (« Touchez-en une pour la voir nette »). En
 * mode normal : la vignette, jamais la pleine résolution (RE-1). La décision
 * vient de `progressiveImage` (`@jp/ui`) ; ce composant ne fait que l'appliquer
 * — le catalogue, le fil et les vitrines le prendront tel quel.
 */
import { useState } from 'react';
import { Image, Pressable, type ImageStyle, type StyleProp } from 'react-native';
import { progressiveImage } from '@jp/ui';

import { useEconomie } from '../noyau/EconomieContexte.js';

export function ImageAdaptee({
  url,
  placeholder,
  libelle,
  indice,
  style,
}: {
  readonly url: string;
  readonly placeholder: string;
  /** Ce que montre l'image, pour le lecteur d'écran. */
  readonly libelle: string;
  /** « Touchez pour la voir nette », dans la langue de l'écran — affiché au lecteur d'écran seulement. */
  readonly indice?: string;
  readonly style?: StyleProp<ImageStyle>;
}) {
  const { actif } = useEconomie();
  const [demandee, setDemandee] = useState(false);
  const p = progressiveImage({ url, placeholder, dataSaver: actif && !demandee });
  const image = (
    <Image
      source={{ uri: p.show }}
      style={[{ backgroundColor: p.backgroundWhileLoading }, style]}
      accessibilityLabel={libelle}
    />
  );
  if (!actif || demandee) return image;
  return (
    <Pressable
      onPress={() => setDemandee(true)}
      accessibilityRole="imagebutton"
      // Un Pressable accessible REGROUPE ses enfants : le libellé de l'image
      // n'y arrive pas, il faut le lui donner ici.
      accessibilityLabel={libelle}
      {...(indice ? { accessibilityHint: indice } : {})}
    >
      {image}
    </Pressable>
  );
}
