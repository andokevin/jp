/**
 * La page de retour de paiement — F4.1, écran web
 *
 * Papi renvoie le navigateur ici à la fin de sa page de paiement
 * (`successUrl` / `failureUrl`). **Elle ne décide rien** : l'issue réelle
 * vient de la notification et de la relecture côté serveur (D3). Un
 * `?issue=succes` se tape à la main ; la page dit donc « paiement envoyé »,
 * jamais « commande payée », et renvoie dans l'application, qui relit.
 *
 * Même parti que le retour de vérification (F0.6) : un lien que la personne
 * actionne elle-même, pas une redirection vers `jp://` qu'un navigateur
 * pourrait refuser.
 */
import { LABELS, screenLanguage, type ScreenLanguage } from '@jp/identite';
import type { Language } from '@jp/i18n';

import { styleRacine } from '../../../composants/theme.js';
import { lienApplication, issueDe, type IssueRetour } from '../retour.js';
import '../../verification/verification.css';

const LIBELLES: Readonly<
  Record<
    ScreenLanguage,
    Record<IssueRetour, { titre: string; corps: string }> & { ouvrir: string; fermer: string }
  >
> = {
  fr: {
    envoye: {
      titre: 'Paiement envoyé',
      corps:
        'Revenez dans l’application JP : elle confirme votre commande dès que le paiement est reçu.',
    },
    echoue: {
      titre: 'Paiement non abouti',
      corps: 'Rien n’a été débité. Vous pouvez réessayer depuis votre commande dans l’application.',
    },
    ouvrir: 'Retourner dans JP',
    fermer: 'Vous pouvez fermer cette page.',
  },
  mg: {
    envoye: {
      titre: 'Lasa ny fandoavana',
      corps: 'Miverena ao amin’ny JP : hamafisiny ny kaomandinao rehefa voaray ny vola.',
    },
    echoue: {
      titre: 'Tsy tontosa ny fandoavana',
      corps: 'Tsy nisy vola niala. Afaka manandrana indray ao amin’ny kaomandinao ianao.',
    },
    ouvrir: 'Hiverina amin’ny JP',
    fermer: 'Azonao akatona ity pejy ity.',
  },
};

export function RetourPaiement({
  initialLanguage,
  search,
}: {
  readonly initialLanguage?: Language;
  readonly search?: string;
}) {
  const language: ScreenLanguage = screenLanguage(initialLanguage ?? 'fr');
  const t = LIBELLES[language];
  const issue = issueDe(search ?? '');
  return (
    <div className="jp-retour" style={styleRacine()} lang={language}>
      <div className="jp-retour-marque">
        JP<span>{LABELS[language].brandTail}</span>
      </div>
      <main className="jp-retour-carte">
        <div
          className="jp-retour-vignette"
          data-etat={issue === 'envoye' ? 'recu' : 'interrompu'}
          aria-hidden="true"
        >
          {issue === 'envoye' ? '⛉' : '↻'}
        </div>
        <h1 className="jp-retour-titre">{t[issue].titre}</h1>
        <p className="jp-retour-corps">{t[issue].corps}</p>
        <a className="jp-retour-bouton" href={lienApplication(search ?? '')}>
          {t.ouvrir}
        </a>
        <p className="jp-retour-note">{t.fermer}</p>
      </main>
    </div>
  );
}
