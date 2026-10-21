/**
 * Le point de montage — S9.2, étendu par F0.2
 *
 * `apps/web` n'en avait aucun : le paquet ne servait jusqu'ici qu'à fabriquer
 * des balises d'aperçu de lien. Il porte désormais le parcours d'identité
 * *(F0.1)*, la gestion de ses appareils *(F0.2)* et le retour de vérification
 * *(F0.6)*.
 *
 * **C'est ici que le client API est instancié pour le web**, avec sa rotation
 * branchée sur une session EN MÉMOIRE — voir `noyau/session-memoire.ts` pour
 * la décision et sa date de péremption. Aucun routeur : deux vues, un état.
 * Une URL qui mémoriserait « je suis au milieu d'un code à usage unique » ne
 * mènerait nulle part au rechargement.
 *
 * L'adresse de l'API vient de l'environnement de compilation. Le repli vise le
 * serveur local pour que `pnpm --filter @jp/web dev` marche sans configurer
 * quoi que ce soit.
 */
import { StrictMode, useCallback, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ClientApi, IdentityClient, libelleDepuisUserAgent, screenLanguage } from '@jp/identite';
import type { auth } from '@jp/contracts';
import type { Language } from '@jp/i18n';

import { ContestationScreen, LoginScreen } from './features/identite/index.js';
import { AppareilsConnectes } from './features/reglages/index.js';
import { RetourVerification } from './features/verification/index.js';
import { RetourPaiement } from './features/paiement/index.js';
import { styleRacine } from './composants/theme.js';
import { creerSessionMemoire } from './noyau/session-memoire.js';
import { langueAuDemarrage } from './langue.js';
import './composants/jp.css';

const BASE_API = import.meta.env['VITE_API_BASE'] ?? 'http://127.0.0.1:3000';
// F0.8 : le choix mémorisé, sinon le navigateur, sinon le malgache (RL-2, RL-3).
const LANGUE: Language = langueAuDemarrage();

/** Trois vues, un état. La quatrième — le catalogue — est la tranche 1. */
type Vue =
  | { readonly quoi: 'login'; readonly motif?: 'session-expiree' | 'session-fermee' }
  | { readonly quoi: 'accueil' }
  | { readonly quoi: 'appareils' };

function Application() {
  const [vue, setVue] = useState<Vue>({ quoi: 'login' });
  const compte = useRef<{ email: string; aUnMotDePasse: boolean } | null>(null);

  const { client, session } = useMemo(() => {
    const identite = new IdentityClient({ base: BASE_API, language: LANGUE });
    const memoire = creerSessionMemoire(identite);
    return {
      session: memoire,
      client: new ClientApi({
        base: BASE_API,
        langue: LANGUE,
        // Le libellé vient du navigateur, et il reste GROSSIER à dessein :
        // « Navigateur Chrome » suffit à reconnaître une ligne dans une liste
        // de trois. Plus précis servirait à reconnaître la personne, pas son
        // appareil — ce que RG-7 refuse déjà pour l'adresse IP.
        libelleAppareil: libelleDepuisUserAgent(globalThis.navigator?.userAgent),
        session: memoire.jeton,
        rafraichir: memoire.rafraichir,
      }),
    };
  }, []);

  const surSession = useCallback(
    (reponse: auth.SessionResponse) => {
      session.ouvrir(reponse);
      compte.current = { email: reponse.user.email, aUnMotDePasse: reponse.user.hasPassword };
      setVue({ quoi: 'accueil' });
    },
    [session],
  );

  const surSessionPerdue = useCallback(
    (motif: 'perimee' | 'reutilisation') => {
      session.fermer();
      setVue({
        quoi: 'login',
        motif: motif === 'reutilisation' ? 'session-fermee' : 'session-expiree',
      });
    },
    [session],
  );

  if (vue.quoi === 'appareils' && compte.current) {
    return (
      <AppareilsConnectes
        client={client}
        language={screenLanguage(LANGUE)}
        email={compte.current.email}
        aUnMotDePasse={compte.current.aUnMotDePasse}
        surRetour={() => setVue({ quoi: 'accueil' })}
        surSessionPerdue={surSessionPerdue}
      />
    );
  }

  if (vue.quoi === 'accueil') {
    return <Jalon surAppareils={() => setVue({ quoi: 'appareils' })} />;
  }

  return (
    <LoginScreen
      base={BASE_API}
      initialLanguage={LANGUE}
      onSession={surSession}
      {...(vue.quoi === 'login' && vue.motif ? { motif: vue.motif } : {})}
    />
  );
}

/**
 * Ce qu'il y a APRÈS la connexion sur le web — pas encore écrit.
 *
 * Il porte la seule entrée vers « Appareils connectés » : sans elle, l'écran
 * serait livré sans aucun chemin pour l'atteindre, recette comprise.
 *
 * Il réutilise le cadre de la carte d'authentification plutôt que d'inventer
 * une mise en page pour un jalon : même wordmark, même carte centrée à 480px.
 */
function Jalon({ surAppareils }: { readonly surAppareils: () => void }) {
  return (
    <div className="jp-auth">
      <main className="jp-centre">
        <div className="jp-marque">
          JP<span> — Je prends</span>
        </div>
        <div className="jp-carte">
          <h1 className="jp-titre-reglages">Session ouverte</h1>
          <p className="jp-sous-titre">
            Le jeton d’accès se renouvelle tout seul le temps de cet onglet. Recharger la page
            déconnecte : la session web ne sera persistée que le jour où le serveur posera un
            cookie.
          </p>
          <button type="button" className="jp-reessayer" onClick={surAppareils}>
            Appareils connectés
          </button>
        </div>
      </main>
    </div>
  );
}

const racine = document.getElementById('racine');
if (!racine) throw new Error('élément #racine introuvable');

/**
 * Le retour de vérification *(F0.6)* est une page à part : le navigateur y
 * atterrit en fin de parcours chez le prestataire, hors de toute session. Elle
 * n'a rien à faire dans l'état de l'application.
 */
const chemin = window.location.pathname;
const page = chemin.startsWith('/verification/retour') ? (
  <RetourVerification search={window.location.search} />
) : chemin.startsWith('/paiement/retour') ? (
  // F4.1 — Papi renvoie le navigateur ici ; l'issue réelle est relue par l'application.
  <RetourPaiement search={window.location.search} initialLanguage={LANGUE} />
) : chemin.startsWith('/email/contester') ? (
  // F0.15 — le lien envoyé à l'ancienne adresse.
  <ContestationScreen base={BASE_API} search={window.location.search} initialLanguage={LANGUE} />
) : (
  <Application />
);

/*
 * Les variables du thème sont posées UNE FOIS, à la racine.
 *
 * Elles l'étaient jusqu'ici par chaque page — `PageAuth`, `PageReglages` — et
 * le jalon, qui n'est ni l'une ni l'autre, s'est affiché sans aucun style :
 * chaque `var(--jp-…)` était vide, donc plus de fond, plus de bordure, et un
 * bouton retombé en texte nu. Une page ne peut plus oublier ce qu'elle n'a
 * plus à fournir. Les cadres gardent le leur : ils sont exportés, et doivent
 * rester autonomes hors de ce point de montage.
 */
createRoot(racine).render(
  <StrictMode>
    <div style={styleRacine()}>{page}</div>
  </StrictMode>,
);
