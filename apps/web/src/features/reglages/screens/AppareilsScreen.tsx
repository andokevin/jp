/**
 * « Appareils connectés » — F0.2, version web
 *
 * Mêmes règles que le natif, parce qu'elles viennent du même réducteur : la
 * liste, la confirmation, le 403, la preuve, le rejeu. Ce fichier ne décide
 * rien — il rend.
 *
 * **Aucune adresse IP, aucune ville, aucune carte** *(RG-7)*. Une IP mobile
 * change tous les jours à Antananarivo : elle n'aide personne à reconnaître
 * son appareil, elle inquiète, et elle fuit à la première capture d'écran
 * partagée.
 *
 * Ce que le web apporte, et que le natif n'a pas à porter :
 *
 *   · `<dialog>` natif — fond inerte, focus piégé, Échap qui referme, sans
 *     qu'on écrive une ligne pour ça ;
 *   · une liste sémantique `<ul>/<li>`, donc annoncée « liste de trois
 *     éléments » par un lecteur d'écran ;
 *   · des cibles de 44px minimum et des anneaux de focus visibles, qui sont
 *     une exigence proprement clavier.
 */
import { useEffect, useRef } from 'react';
import {
  autresAppareils,
  estNavigateur,
  LABELS,
  libelleDerniereActivite,
  peutToutDeconnecter,
  revokedLabel,
  withCount,
  type Appareils,
  type ScreenLanguage,
} from '@jp/identite';

import { BandeauHorsLigne } from '../../identite/components/chrome.js';
import {
  IconeAlerteTriangle,
  IconeBouclierCoche,
  IconeCoche,
  IconeOrdinateur,
  IconeRafraichir,
  IconeSortie,
  IconeTelephone,
} from '../../../composants/icones.js';
import { PageReglages } from '../components/chrome.js';

export function AppareilsScreen({
  appareils,
  language,
  surRetour,
  preuve,
}: {
  readonly appareils: Appareils;
  readonly language: ScreenLanguage;
  readonly surRetour: () => void;
  /** L'écran de preuve, monté par l'appelant — voir `AppareilsConnectes`. */
  readonly preuve: React.ReactNode;
}) {
  const t = LABELS[language];
  const { state } = appareils;
  const sessions = state.sessions;
  const erreur = state.offline ? null : state.failure;
  const maintenant = Date.now();

  const bandeau =
    state.offline && sessions ? (
      <BandeauHorsLigne language={language} />
    ) : state.revoked !== null ? (
      <p className="jp-succes-bandeau" role="status">
        <IconeCoche taille={18} />
        <span>{revokedLabel(t, state.revoked)}</span>
      </p>
    ) : undefined;

  return (
    <PageReglages retour={t.settings} surRetour={surRetour} {...(bandeau ? { bandeau } : {})}>
      <h1 className="jp-titre-reglages">{t.devicesTitle}</h1>
      <p className="jp-sous-titre">{t.devicesSubtitle}</p>

      {sessions === null && state.pending ? <Squelettes /> : null}

      {sessions === null && erreur ? (
        <div className="jp-bloc">
          <span className="jp-pastille jp-pastille-danger">
            <IconeAlerteTriangle />
          </span>
          <p className="jp-bloc-titre">{t.devicesError}</p>
          {/*
           * La phrase qui rassure sur ce qui compte : une panne réseau ne met
           * pas les données en danger. Sans elle, « la liste n'a pas pu être
           * chargée » sur un écran de sécurité se lit comme une brèche.
           */}
          <p className="jp-bloc-texte">{t.devicesErrorHelp}</p>
          <button type="button" className="jp-reessayer" onClick={() => void appareils.recharger()}>
            <IconeRafraichir />
            <span>{t.retry}</span>
          </button>
        </div>
      ) : null}

      {sessions ? (
        <ul className="jp-liste">
          {sessions.map((s) => (
            <li key={s.id}>
              <div className="jp-rangee">
                <span className="jp-vignette">
                  {estNavigateur(s.appareil) ? <IconeOrdinateur /> : <IconeTelephone />}
                </span>
                <div className="jp-rangee-textes">
                  {/*
                   * Le libellé vient de l'APPAREIL : il est rendu comme du
                   * contenu, sur une seule ligne tronquée. Un nom de 64
                   * caractères ne doit ni pousser l'action hors de vue, ni se
                   * faire passer pour un texte de JP *(D6)*.
                   */}
                  <p className="jp-nom" title={s.appareil}>
                    {s.appareil}
                  </p>
                  <p className="jp-activite">{libelleDerniereActivite(s, t, maintenant)}</p>
                </div>
                <div className="jp-rangee-action">
                  {s.courante ? (
                    <span className="jp-badge">
                      <IconeCoche taille={13} />
                      {t.thisDevice}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="jp-deconnecter"
                      disabled={state.working || state.offline}
                      onClick={() =>
                        appareils.demander({ type: 'un', id: s.id, appareil: s.appareil })
                      }
                    >
                      {t.disconnect}
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {/*
       * L'état « appareil unique » — la récompense du ménage. Il REMPLACE le
       * bouton global au lieu de l'afficher inactif : un bouton qui ne
       * couperait rien suggérerait qu'il reste quelque chose à couper.
       */}
      {sessions && !peutToutDeconnecter(sessions) ? (
        <>
          <div className="jp-bloc">
            <span className="jp-pastille jp-pastille-succes">
              <IconeBouclierCoche taille={24} />
            </span>
            <p className="jp-bloc-titre">{t.devicesAlone}</p>
            <p className="jp-bloc-texte">{t.devicesAloneHelp}</p>
          </div>
          <p className="jp-securise">
            <IconeBouclierCoche taille={15} />
            <span>{t.devicesSecured}</span>
          </p>
        </>
      ) : null}

      {sessions && peutToutDeconnecter(sessions) ? (
        <div className="jp-bloc-global">
          <button
            type="button"
            className="jp-destructif-contour"
            disabled={state.working || state.offline}
            onClick={() =>
              appareils.demander({ type: 'tous', nombre: autresAppareils(sessions).length })
            }
          >
            {t.disconnectAll}
          </button>
          {/*
           * La phrase est SOUS le bouton, pas dedans : le libellé dit ce qu'on
           * coupe, cette ligne dit ce qu'on garde. C'est la réassurance qui
           * fait qu'on ose cliquer.
           */}
          <p className="jp-aide-globale">
            {state.offline ? t.offlineAction : t.disconnectAllKeepsThis}
          </p>
        </div>
      ) : null}

      <Dialogue ouvert={state.confirmation !== null} surFermeture={appareils.annuler}>
        {state.confirmation ? (
          <>
            <span className="jp-pastille jp-pastille-danger">
              {state.confirmation.type === 'tous' ? <IconeSortie /> : <IconeAlerteTriangle />}
            </span>
            <h2 className="jp-dialogue-titre">
              {state.confirmation.type === 'tous' ? t.confirmAllTitle : t.confirmOneTitle}
            </h2>

            {state.confirmation.type === 'tous' ? (
              <>
                <p className="jp-dialogue-texte">
                  {withCount(t.confirmAllBody, state.confirmation.nombre)}
                </p>
                <p className="jp-dialogue-texte">{t.confirmAllKeeps}</p>
              </>
            ) : (
              <p className="jp-dialogue-texte">
                <span className="jp-cite">« {state.confirmation.appareil} »</span>{' '}
                {t.confirmOneSuffix}
              </p>
            )}

            <div className="jp-dialogue-actions">
              <button type="button" className="jp-bouton-texte" onClick={appareils.annuler}>
                {t.cancel}
              </button>
              <button
                type="button"
                className="jp-destructif-plein"
                disabled={state.working}
                onClick={appareils.confirmer}
              >
                {state.confirmation.type === 'tous'
                  ? withCount(t.confirmAllButton, state.confirmation.nombre)
                  : t.disconnect}
              </button>
            </div>
          </>
        ) : null}
      </Dialogue>

      <Dialogue ouvert={state.proof !== null} surFermeture={appareils.preuveAnnulee}>
        {preuve}
      </Dialogue>
    </PageReglages>
  );
}

/**
 * Le `<dialog>` natif, piloté par une propriété.
 *
 * `showModal()` et `close()` ne sont pas déclaratifs : c'est l'effet qui les
 * appelle. Rendre l'élément avec l'attribut `open` ferait un dialogue NON
 * modal — fond toujours cliquable, focus non piégé, Échap sans effet — qui
 * ressemble au bon à l'œil et ne l'est pour personne d'autre.
 */
function Dialogue({
  ouvert,
  surFermeture,
  children,
}: {
  readonly ouvert: boolean;
  readonly surFermeture: () => void;
  readonly children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (ouvert && !element.open) element.showModal();
    if (!ouvert && element.open) element.close();
  }, [ouvert]);

  return (
    <dialog
      ref={ref}
      className="jp-dialogue"
      // `close` couvre les deux sorties que le navigateur gère seul : la
      // touche Échap et la fermeture programmée. Sans lui, l'état resterait
      // « ouvert » après un Échap, et le dialogue ne se rouvrirait jamais.
      onClose={surFermeture}
      onClick={(e) => {
        // Un clic sur le `::backdrop` a pour cible le `<dialog>` lui-même.
        if (e.target === ref.current) surFermeture();
      }}
    >
      {children}
    </dialog>
  );
}

/** Des rangées grises, pas un tourniquet : elles annoncent la forme de ce qui vient. */
function Squelettes() {
  return (
    <ul className="jp-liste" aria-busy="true">
      {[0, 1, 2, 3].map((i) => (
        <li key={i}>
          <div className="jp-rangee">
            <span className="jp-vignette" />
            <div className="jp-rangee-textes">
              <span className="jp-squelette jp-squelette-long" style={{ display: 'block' }} />
              <span className="jp-squelette jp-squelette-court" style={{ display: 'block' }} />
            </div>
            <div className="jp-rangee-action">
              <span className="jp-squelette jp-squelette-action" style={{ display: 'block' }} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
