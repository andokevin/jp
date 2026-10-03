/**
 * La jonction file hors ligne ↔ client API — F0.2
 *
 * **Elle n'existait pas.** `FileEcritures` savait empiler et rejouer,
 * `ClientApi` savait envoyer, et rien ne les présentait l'un à l'autre : la
 * file se remplissait sans que personne ne la vide. La spécification technique
 * le note en toutes lettres au §12 — « aucun test ne couvre la jonction entre
 * la file hors ligne et le client API, parce que cette jonction n'existe pas ».
 *
 * Ce fichier est cette jonction, et il tient en une ligne utile. Ce qui compte
 * n'est pas sa taille, c'est **ce qu'il transmet** : la clé d'idempotence du
 * GESTE, fabriquée au moment où l'utilisatrice a appuyé, et non au moment de
 * l'envoi. Sans elle, une commande partie juste avant la coupure repartirait
 * en double au retour du réseau *(RB10, décision D5)*.
 */
import type { ClientApi, NetworkSubscription } from '@jp/identite';

import type { EcritureEnAttente, FileEcritures } from './hors-ligne.js';

export interface OptionsSynchronisation {
  readonly client: Pick<ClientApi, 'appeler'>;
  readonly file: FileEcritures;
  readonly ecouterReseau: NetworkSubscription;
  /** Pour l'écran : combien d'écritures sont parties, combien attendent encore. */
  readonly surRejeu?: (bilan: { envoyees: number; restantes: number }) => void;
}

/**
 * Branche le rejeu sur le retour du réseau. Rend la fonction de débranchement.
 *
 * **Un seul rejeu à la fois.** NetInfo peut annoncer plusieurs retours en
 * quelques secondes — passage de la donnée mobile au wifi, réseau qui
 * vacille — et deux rejeux concurrents enverraient deux fois les mêmes
 * écritures. Le serveur les reconnaîtrait par leur clé d'idempotence, donc
 * sans dommage ; mais sur un forfait compté au mégaoctet, l'envoyer deux fois
 * se paie quand même.
 */
export function brancherSynchronisation(options: OptionsSynchronisation): () => void {
  let enCours = false;

  const rejouer = async () => {
    if (enCours) return;
    enCours = true;
    try {
      const bilan = await options.file.rejouer(async (e: EcritureEnAttente) => {
        await options.client.appeler(e.methode, e.chemin, e.corps, e.cleIdempotence);
      });
      options.surRejeu?.(bilan);
    } finally {
      enCours = false;
    }
  };

  return options.ecouterReseau({
    onOnline: () => void rejouer(),
    // Rien à faire à la coupure : `rejouer` s'arrête déjà de lui-même à la
    // première écriture qui ne part pas, et laisse la suite en attente.
    onOffline: () => undefined,
  });
}
