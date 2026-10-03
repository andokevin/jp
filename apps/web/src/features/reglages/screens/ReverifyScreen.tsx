/**
 * « Confirmez que c'est bien vous » — F0.2, R-C17 / décision D10
 *
 * Jumeau web de `EcranPreuveIdentite`. Comme lui, il ne sait rien des
 * appareils : il prouve une identité, ouvre dix minutes de confiance, et rend
 * la main. Le paiement, le retrait et le changement d'adresse le
 * rebrancheront tel quel.
 *
 * Ce qu'il apporte de proprement WEB :
 *
 *   · un `<form>`, donc la touche Entrée valide sans qu'on l'écoute ;
 *   · le mot de passe dans un `<input type="password">`, que le gestionnaire
 *     de mots de passe du navigateur reconnaît et remplit ;
 *   · le focus posé sur le premier champ à l'ouverture — c'est le `<dialog>`
 *     parent qui le piège, ici on ne fait que le placer.
 */
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { LABELS, maskEmail, withTime, type Reverify, type ScreenLanguage } from '@jp/identite';
import { reservationTimer } from '@jp/ui';

import { BoutonPrincipal, IconeHorloge, MessageErreur } from '../../../composants/champs.js';
import { IconeBouclier } from '../../../composants/icones.js';
import { OtpInputForm } from '../../../composants/OtpInputForm.js';

const ID_ERREUR = 'jp-error-preuve';

export function ReverifyScreen({
  flow,
  language,
  email,
  surAnnulation,
}: {
  readonly flow: Reverify;
  readonly language: ScreenLanguage;
  readonly email: string;
  readonly surAnnulation: () => void;
}) {
  const t = LABELS[language];
  const { state, dispatch } = flow;
  // Hors ligne masque l'erreur : la préséance est portée par le réducteur.
  const erreur = state.offline ? null : state.failure;
  const [visible, setVisible] = useState(false);
  const champ = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    // On arrive ici pour taper un secret, pas pour choisir où le taper.
    if (state.step === 'password') champ.current?.focus();
  }, [state.step]);

  const minuteur =
    state.expiresAt !== null
      ? reservationTimer(new Date(state.expiresAt), new Date(flow.now))
      : null;
  const codeDemande = state.expiresAt !== null;

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    if (state.step === 'code' && !codeDemande) flow.useCode();
    else void flow.submit();
  };

  return (
    <form onSubmit={soumettre} noValidate>
      <span className="jp-pastille jp-pastille-identite">
        <IconeBouclier taille={22} />
      </span>

      <h2 className="jp-dialogue-titre">{t.reverifyTitle}</h2>

      {/*
       * La phrase qui explique POURQUOI on redemande. Sans elle, l'écran est
       * lu comme un bug — et quelqu'un qui croit à un bug ferme l'onglet.
       */}
      <p className="jp-dialogue-texte">{t.reverifyExplain}</p>

      {state.step === 'password' ? (
        <>
          <div className="jp-champ">
            <label className="jp-label" htmlFor="jp-mot-de-passe">
              {t.reverifyPasswordLabel}
            </label>
            <input
              id="jp-mot-de-passe"
              ref={champ}
              className="jp-saisie"
              // `type` bascule : c'est ce qui fait fonctionner l'œil, et ce que
              // le gestionnaire de mots de passe du navigateur reconnaît.
              type={visible ? 'text' : 'password'}
              value={state.password}
              autoComplete="current-password"
              aria-invalid={erreur !== null}
              {...(erreur ? { 'aria-describedby': ID_ERREUR } : {})}
              onChange={(e) => dispatch({ type: 'setPassword', value: e.target.value })}
            />
          </div>

          <button
            type="button"
            className="jp-oeil"
            aria-pressed={visible}
            onClick={() => setVisible((v) => !v)}
          >
            {visible ? t.hidePassword : t.showPassword}
          </button>

          {erreur ? <MessageErreur id={ID_ERREUR} texte={erreur.message} /> : null}

          {/* Toujours offert, même à un compte qui A un mot de passe : on en
              oublie un, et l'impasse serait sans issue. */}
          <button type="button" className="jp-modifier" onClick={flow.useCode}>
            {t.reverifyUseCode}
          </button>
        </>
      ) : (
        <>
          <p className="jp-envoi">
            {codeDemande ? t.reverifyCodeSentTo : t.reverifyCodeWillBeSent}{' '}
            <span className="jp-masque">{maskEmail(email)}</span>
          </p>

          {codeDemande ? (
            <>
              <OtpInputForm
                cases={state.boxes}
                label={t.screen2Label}
                enErreur={erreur !== null}
                {...(erreur ? { decritPar: ID_ERREUR } : {})}
                surPose={(index, text) => dispatch({ type: 'setCodeBox', index, text })}
                surEffacement={(index) => dispatch({ type: 'clearCodeBox', index })}
              />

              {erreur ? <MessageErreur id={ID_ERREUR} texte={erreur.message} /> : null}

              <div className="jp-ligne-minuteur">
                {minuteur ? (
                  <span className="jp-minuteur" style={{ color: minuteur.color }}>
                    <IconeHorloge />
                    <span>{withTime(t.screen2Validity, minuteur.label)}</span>
                  </span>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  className="jp-renvoi"
                  disabled={!flow.canResend}
                  onClick={flow.resend}
                >
                  {t.screen2Resend}
                </button>
              </div>
            </>
          ) : (
            erreur && <MessageErreur id={ID_ERREUR} texte={erreur.message} />
          )}
        </>
      )}

      {state.offline ? <p className="jp-aide">{t.reverifyOffline}</p> : null}

      <div className="jp-dialogue-actions">
        <button type="button" className="jp-bouton-texte" onClick={surAnnulation}>
          {t.cancel}
        </button>
      </div>

      {/*
       * Un compte sans mot de passe qui n'a pas encore demandé son code voit
       * « Recevoir le code » : le bouton principal porte l'étape suivante, il
       * ne confirme pas quelque chose qui n'a pas été saisi.
       */}
      <BoutonPrincipal
        libelle={state.step === 'code' && !codeDemande ? t.reverifySend : t.reverifyConfirm}
        libelleAttente={t.waiting}
        enCours={state.pending}
        actif={
          state.step === 'code' && !codeDemande ? !state.pending && !state.offline : flow.canSubmit
        }
        surAppui={() => {
          if (state.step === 'code' && !codeDemande) flow.useCode();
          else void flow.submit();
        }}
      />
    </form>
  );
}
