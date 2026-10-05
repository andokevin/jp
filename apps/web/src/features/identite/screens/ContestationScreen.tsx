/**
 * La page de contestation d'un changement d'adresse — F0.15, design §4
 *
 * Le lien du courriel envoyé à l'ANCIENNE adresse mène ici. La personne n'a
 * peut-être plus l'application, ni de session : la page est publique, et le
 * jeton du lien est la seule preuve (RE-5).
 *
 * **Un bouton, jamais une action à l'ouverture** : un aperçu de lien
 * (messagerie, antivirus) qui ouvre l'adresse ne doit pas contester à la place
 * de la personne.
 */
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { EMAIL_CHANGE_LABELS, EmailChangeClient, fill, screenLanguage } from '@jp/identite';
import type { ScreenLanguage } from '@jp/identite';
import type { Language } from '@jp/i18n';

import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { PageAuth } from '../components/chrome.js';
import { memoriserLangue } from '../../../langue.js';

/** Le lien de récupération de l'application (F0.3) : le web n'a pas ce parcours. */
export const LIEN_RECUPERATION = 'jp://recuperation';

type Etat =
  | { readonly quoi: 'pret' }
  | { readonly quoi: 'envoi' }
  | { readonly quoi: 'fait'; readonly email: string }
  | { readonly quoi: 'invalide'; readonly message: string };

/** Le jeton de l'adresse (`?jeton=…`), ou `null`. */
export function jetonDepuis(search: string): string | null {
  const j = new URLSearchParams(search).get('jeton');
  return j && /^[A-Za-z0-9_-]{43}$/.test(j) ? j : null;
}

export function ContestationScreen(props: {
  readonly base: string;
  readonly search: string;
  readonly initialLanguage?: Language;
  /** Injectable pour les tests. */
  readonly fetch?: typeof fetch;
}) {
  const [language, setLanguage] = useState<ScreenLanguage>(() =>
    props.initialLanguage ? screenLanguage(props.initialLanguage) : 'mg',
  );
  const t = EMAIL_CHANGE_LABELS[language];
  const jeton = jetonDepuis(props.search);
  const [etat, setEtat] = useState<Etat>(() =>
    jeton === null ? { quoi: 'invalide', message: '' } : { quoi: 'pret' },
  );

  // Le jeton lu, on le retire de la barre d'adresse (revue) : il ne reste ni
  // dans l'historique du navigateur, ni dans un partage d'écran. Le composant
  // garde sa valeur — lue une fois, au premier rendu.
  const [jetonLu] = useState(jeton);
  useEffect(() => {
    if (jetonLu !== null && typeof window !== 'undefined') {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [jetonLu]);

  const contester = async (e: FormEvent) => {
    e.preventDefault();
    if (jetonLu === null || etat.quoi === 'envoi') return;
    setEtat({ quoi: 'envoi' });
    try {
      const client = new EmailChangeClient({
        base: props.base,
        language,
        ...(props.fetch ? { fetch: props.fetch } : {}),
      });
      const { email } = await client.contest(jetonLu);
      setEtat({ quoi: 'fait', email });
    } catch (err) {
      const message = (err as { body?: { message?: string } | null }).body?.message ?? '';
      setEtat({ quoi: 'invalide', message });
    }
  };

  return (
    <PageAuth
      language={language}
      offline={false}
      onLanguage={(l) => {
        memoriserLangue(l);
        setLanguage(l);
      }}
    >
      <form onSubmit={contester} noValidate>
        {etat.quoi === 'pret' || etat.quoi === 'envoi' ? (
          <>
            <h1 className="jp-titre">{t.contestTitle}</h1>
            <p className="jp-soutien">{t.contestIntro}</p>
            <BoutonPrincipal
              libelle={t.contestButton}
              libelleAttente={t.waiting}
              enCours={etat.quoi === 'envoi'}
              actif={etat.quoi === 'pret'}
              surAppui={() => undefined}
            />
          </>
        ) : null}

        {etat.quoi === 'fait' ? (
          <>
            <h1 className="jp-titre">{t.doneTitle}</h1>
            <p className="jp-soutien" role="status">
              {fill(t.contested, { email: etat.email })}
            </p>
            <a className="jp-bouton" href="/">
              {t.signIn}
            </a>
          </>
        ) : null}

        {etat.quoi === 'invalide' ? (
          <>
            <h1 className="jp-titre">{t.contestTitle}</h1>
            <MessageErreur id="jp-erreur-contestation" texte={etat.message || t.loadFailed} />
            <a className="jp-lien" href={LIEN_RECUPERATION}>
              {t.recover}
            </a>
          </>
        ) : null}
      </form>
    </PageAuth>
  );
}
