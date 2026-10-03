/**
 * L'ossature d'une page de réglages — F0.2
 *
 * Elle diffère de `PageAuth` sur un point qui n'est pas cosmétique : ici, on
 * vient de quelque part et on y retourne. D'où le lien de retour, absent de
 * l'écran de connexion — qui, lui, est un point d'entrée et n'a pas d'arrière.
 *
 * La carte plafonne à 480px et se centre, comme celle de l'authentification :
 * une page de réglages étalée sur 1 600px de large ne se lit pas, et ces
 * écrans sont d'abord ouverts depuis un téléphone.
 */
import type { ReactNode } from 'react';

import { IconeRetour } from '../../../composants/icones.js';
import { styleRacine } from '../../../composants/theme.js';

export function PageReglages({
  retour,
  surRetour,
  bandeau,
  children,
}: {
  readonly retour: string;
  readonly surRetour: () => void;
  /** Hors ligne ou succès — au-dessus de tout, parce qu'ils priment sur le reste. */
  readonly bandeau?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className="jp-reglages" style={styleRacine()}>
      <header className="jp-barre">
        <button type="button" className="jp-retour" onClick={surRetour}>
          <IconeRetour />
          <span>{retour}</span>
        </button>
        <span className="jp-marque">
          JP<span> — Je prends</span>
        </span>
      </header>

      {bandeau}

      <main className="jp-carte-reglages">{children}</main>
    </div>
  );
}
