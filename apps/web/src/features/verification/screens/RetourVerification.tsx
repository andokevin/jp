/**
 * La page de retour de vérification — F0.6, écran web
 *
 * **C'est la seule page web du parcours, et elle ne vérifie rien.** Le
 * navigateur y atterrit quand le parcours du prestataire se termine ; le
 * verdict, lui, arrive par un webhook côté serveur, pas par cette page. Elle
 * n'appelle donc aucune API : elle dit ce qui s'est passé, et renvoie dans
 * l'application où le résultat s'affichera.
 *
 * **Pourquoi une page web plutôt qu'un retour direct dans l'application.** Le
 * parcours s'ouvre dans le navigateur du système ; au bout, c'est le
 * prestataire qui décide où rediriger. Un lien `jp://` posé là ne marcherait
 * pas partout — certains navigateurs refusent d'ouvrir un schéma personnalisé
 * depuis une redirection. Une page ordinaire, avec un bouton que la personne
 * actionne elle-même, marche dans tous les cas.
 *
 * Trois variantes, et aucune ne ment : « reçu » ne dit pas « accepté ».
 */
import {
  APP_DEEP_LINK,
  LABELS,
  screenLanguage,
  VERIFICATION_LABELS,
  returnStateFrom,
  type ReturnState,
  type ScreenLanguage,
} from '@jp/identite';
import type { Language } from '@jp/i18n';

import { styleRacine } from '../../../composants/theme.js';
import '../verification.css';

/** Le pictogramme de chaque état. Un caractère, pas une image à charger. */
const SYMBOLE: Readonly<Record<ReturnState, string>> = {
  recu: '⛉',
  interrompu: '↻',
  invalide: '✕',
};

export function RetourVerification({
  initialLanguage,
  search,
}: {
  readonly initialLanguage?: Language;
  /**
   * La chaîne de requête. Injectée plutôt que lue ici : c'est ce qui rend la
   * page vérifiable sans navigateur, et le point d'entrée n'a qu'une ligne à
   * écrire.
   */
  readonly search?: string;
}) {
  const language: ScreenLanguage = screenLanguage(initialLanguage ?? 'fr');
  const t = VERIFICATION_LABELS[language];
  const etat = returnStateFrom(search ?? '');

  const titre =
    etat === 'recu'
      ? t.returnReceivedTitle
      : etat === 'interrompu'
        ? t.returnInterruptedTitle
        : t.returnInvalidTitle;

  const corps =
    etat === 'recu'
      ? t.returnReceivedBody
      : etat === 'interrompu'
        ? t.returnInterruptedBody
        : t.returnInvalidBody;

  const bouton = etat === 'interrompu' ? t.returnResumeApp : t.returnOpenApp;

  return (
    <div className="jp-retour" style={styleRacine()} lang={language}>
      <div className="jp-retour-marque">
        JP<span>{LABELS[language].brandTail}</span>
      </div>

      <main className="jp-retour-carte">
        {/*
         * `aria-hidden` : le pictogramme répète ce que le titre dit déjà. Le
         * lire à voix haute ferait entendre « croix » avant « ce lien n'est
         * plus valide ».
         */}
        <div className="jp-retour-vignette" data-etat={etat} aria-hidden="true">
          {SYMBOLE[etat]}
        </div>

        <h1 className="jp-retour-titre" data-etat={etat}>
          {titre}
        </h1>
        <p className="jp-retour-corps">{corps}</p>

        {/*
         * Un LIEN, pas un bouton : c'est une navigation vers une autre
         * application. Le clavier, le clic du milieu et le menu contextuel s'y
         * comportent comme la personne l'attend, ce qu'un `onClick` sur un
         * `<button>` casserait.
         */}
        <a className="jp-retour-bouton" href={APP_DEEP_LINK}>
          {bouton}
        </a>

        <p className="jp-retour-note">{t.returnClose}</p>
      </main>
    </div>
  );
}
