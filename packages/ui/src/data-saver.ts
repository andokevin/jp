/**
 * Ce que le mode économie de données change — F0.9, CDC §10.2
 *
 * **Une seule règle, pure.** Toute image de liste, tout lecteur vidéo, tout
 * préchargeur la lit ; aucun ne réinvente sa réponse *(spec F0.9 §2)*. Le
 * lecteur et le fil n'existent pas encore (EP02, EP14) : la règle est livrée et
 * testée d'abord, pour qu'ils naissent en la lisant.
 *
 * RE-1 : même en mode normal, une liste n'affiche jamais une image pleine
 * résolution — ce qui change ici, c'est seulement la VIGNETTE
 * (`progressiveImage`).
 */
export interface DataSaverPolicy {
  /** Montrer le placeholder basse définition, et la pleine résolution au toucher seulement. */
  readonly listImages: 'placeholder' | 'thumbnail';
  readonly videoQuality: 'low' | 'auto';
  readonly autoplay: boolean;
  /** Contenus du fil préchargés à l'avance. */
  readonly prefetchCount: number;
}

const NORMAL: DataSaverPolicy = {
  listImages: 'thumbnail',
  videoQuality: 'auto',
  autoplay: true,
  prefetchCount: 3,
};

const ECONOMIE: DataSaverPolicy = {
  listImages: 'placeholder',
  videoQuality: 'low',
  autoplay: false,
  prefetchCount: 1,
};

export function dataSaverPolicy(actif: boolean): DataSaverPolicy {
  return actif ? ECONOMIE : NORMAL;
}
