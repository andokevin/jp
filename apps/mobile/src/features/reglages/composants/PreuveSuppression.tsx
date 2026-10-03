/**
 * La preuve d'identité de la suppression — la brique F0.2, rebranchée
 *
 * **Elle n'apparaît qu'au moment d'envoyer** *(design F0.11 D-5)* : sur un 403
 * `REVERIFICATION_REQUISE`, le réducteur passe `proofRequested` à vrai et la
 * feuille monte par-dessus C. Au succès, `proofDone` rejoue la suppression
 * avec la saisie intacte ; à l'abandon, C revient tel quel avec un message.
 *
 * **L'écran est celui de F0.2** *(RG-12, décision D10)* — mêmes mots, mêmes
 * deux chemins (mot de passe ou code). Seule change la phrase qui dit
 * POURQUOI on redemande. Monté seulement pendant la demande : chaque 403
 * repart d'un état neuf *(voir `PreuveMontee`)*.
 */
import { useEffect } from 'react';
import { ACCOUNT_LABELS } from '@jp/identite';

import { FeuilleModale } from '../../../composants/dialogue.js';
import { useContexteCompte } from '../contexte.js';
import { PreuveMontee } from '../ecrans/PreuveMontee.js';

export function PreuveSuppression() {
  const { compte, language, client, email, aUnMotDePasse } = useContexteCompte();
  const t = ACCOUNT_LABELS[language];
  const demandee = compte.state.proofRequested;
  const { abandonProof, proofDone } = compte;

  // Sans adresse mémorisée, la preuve ne saurait ni quoi proposer ni où
  // envoyer un code — le cas d'une réinstallation partielle. On ne l'ouvre
  // pas : l'abandon ramène C avec son message, qui dit vrai.
  useEffect(() => {
    if (demandee && email === null) abandonProof();
  }, [demandee, email, abandonProof]);

  return (
    <FeuilleModale visible={demandee && email !== null} surFermeture={abandonProof}>
      {demandee && email !== null ? (
        <PreuveMontee
          client={client}
          language={language}
          email={email}
          aUnMotDePasse={aUnMotDePasse}
          surConfirmation={() => void proofDone()}
          surAnnulation={abandonProof}
          explication={t.accountDeleteProofExplain}
          texteHorsLigne={t.accountErrorOfflineAction}
        />
      ) : null}
    </FeuilleModale>
  );
}
