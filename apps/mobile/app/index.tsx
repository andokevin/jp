/**
 * La route « / » — l'aiguillage du démarrage, puis l'authentification
 *
 * **Elle ne décide rien du parcours** : elle lit le trousseau et envoie la
 * personne au bon endroit.
 *
 *   - une session ouverte → les onglets (`/accueil`, `app/(onglets)`) ;
 *   - aucune session → l'accueil invité (F0.10, RI-1 : pas de mur de connexion) ;
 *   - une session périmée ou fermée → l'écran de connexion, avec sa phrase.
 *
 * Tout ce qui vaut pour la vie connectée (le client API et sa rotation, la
 * file hors ligne, la poussée, les pastilles) vit dans `app/(onglets)/_layout.tsx`.
 * Ici ne restent que les secrets rangés à l'ouverture de session.
 *
 * `baseApi(process.env)` est appelé au CHARGEMENT du module, volontairement.
 * Une URL manquante doit faire échouer le démarrage avec une phrase qui nomme
 * la variable, pas produire une application qui s'ouvre et échoue à la
 * première requête en accusant le réseau de la personne.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import {
  GUEST_LABELS,
  guestTokenToAttach,
  screenLanguage,
  shouldForgetGuestToken,
  type StoredGuest,
} from '@jp/identite';
import type { auth } from '@jp/contracts';

import { EcranConnexion } from '../src/features/identite/index.js';
import { AccueilInvite } from '../src/features/invite/index.js';
import { PALETTE, SERIF } from '../src/composants/theme.js';
import { baseApi } from '../src/noyau/config.js';
import { useLangue } from '../src/noyau/LangueContexte.js';
import {
  departDepuis,
  etatSession,
  fermerSession,
  memoriserCompte,
  ouvrirSession,
  secretsDepuisReponse,
} from '../src/noyau/session.js';
import { ordinaire, secret } from '../src/noyau/stockage.js';
import { jetonInviteRange, oublierJetonInvite, reprendreIntention } from '../src/noyau/invite.js';
import { lireDossier } from '../src/noyau/dossier.js';

const BASE = baseApi(process.env);
// En développement seulement : l'adresse réellement gravée, lisible dans le
// terminal d'Expo — la première chose à vérifier quand « pas de connexion ».
if (__DEV__) console.warn('[dev] API :', BASE);

/** Où vont les personnes connectées. */
const ONGLETS: Href = '/accueil';

/**
 * Les destinations de la route « / ».
 *
 * - `lecture` : on n'a pas encore lu le trousseau ;
 * - `invite` : F0.10, l'accueil sans compte (RI-1) ;
 * - `connexion-invite` : l'écran de connexion ouvert DEPUIS l'accueil invité
 *   — son lien devient « Retour » (design §2) ;
 * - `login` : se connecter, avec la raison quand la session est morte.
 */
type Vue =
  | { readonly quoi: 'lecture' }
  | { readonly quoi: 'invite' }
  | { readonly quoi: 'connexion-invite' }
  | { readonly quoi: 'login'; readonly motif: 'aucune' | 'perimee' | 'fermee' };

export default function Accueil() {
  const [vue, setVue] = useState<Vue>({ quoi: 'lecture' });
  /**
   * F0.10 — le jeton invité, gardé en référence : l'écran de connexion le lit
   * de façon SYNCHRONE au moment d'envoyer le code, et le trousseau ne se lit
   * qu'en asynchrone. Relu à chaque ouverture de l'écran de connexion — un
   * « Je prends » (F1.10) a pu en créer un entre-temps.
   */
  const jetonInvite = useRef<StoredGuest | null>(null);
  // F0.3 — un dossier de récupération rangé : « Suivre ma demande ».
  // Relu à CHAQUE retour sur « / » : au retour de /recuperation, le lien doit
  // apparaître ; après un état final, disparaître.
  const [dossier, setDossier] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      void lireDossier(ordinaire).then((d) => setDossier(d?.numero ?? null));
    }, []),
  );
  const lireJetonInvite = useCallback(
    () => guestTokenToAttach(jetonInvite.current, Date.now()),
    [],
  );

  // La langue vient du fournisseur (F0.8) : basculer sur l'écran de connexion
  // la mémorise sur l'appareil, avant même qu'un compte existe (RL-3).
  const { langue, choisir: choisirLangue } = useLangue();

  /*
   * `?motif=perimee|fermee` — posé par une route connectée dont la rotation a
   * été refusée (`app/appareils.tsx`) : les secrets sont déjà effacés, il ne
   * reste qu'à dire pourquoi on est là. Lu une fois, au montage.
   */
  const { connexion, motif } = useLocalSearchParams<{ connexion?: string; motif?: string }>();
  const motifArrivee = useRef<'perimee' | 'fermee' | null>(
    motif === 'perimee' || motif === 'fermee' ? motif : null,
  );

  // ── Le démarrage : lire le trousseau, et ne rien afficher avant ───────────
  useEffect(() => {
    /*
     * `vivant` protège d'une écriture d'état après démontage. La lecture du
     * trousseau prend quelques millisecondes, mais « quelques » n'est pas
     * « zéro » : sur un appareil lent, quelqu'un qui ferme l'application
     * pendant ce laps déclencherait un avertissement React.
     */
    let vivant = true;
    void (async () => {
      const [session, invite] = await Promise.all([etatSession(secret), jetonInviteRange(secret)]);
      jetonInvite.current = invite;
      const suite = departDepuis(session);
      /*
       * Le nettoyage AVANT l'affichage. Une session périmée laisse des secrets
       * morts dans le trousseau ; rien ne les relira jamais, puisque
       * `etatSession` les refuse à chaque démarrage. Les effacer ici est le
       * seul moment où quelqu'un s'en occupe.
       */
      if (suite.quoi === 'login' && suite.motif === 'perimee') await fermerSession(secret);
      if (!vivant) return;
      if (suite.quoi === 'accueil') {
        router.replace(ONGLETS);
        return;
      }
      // F0.10 (RI-1) — sans session, on OUVRE sur l'accueil invité : aucun mur
      // de connexion. Une session PÉRIMÉE ou FERMÉE, elle, garde l'écran de
      // connexion et sa phrase : cette personne a un compte, elle veut y revenir.
      const raison = motifArrivee.current ?? suite.motif;
      if (raison === 'aucune') setVue({ quoi: 'invite' });
      else setVue({ quoi: 'login', motif: raison });
    })();
    return () => {
      vivant = false;
    };
  }, []);

  const surSession = useCallback((session: auth.SessionResponse) => {
    void (async () => {
      /*
       * Rangés AVANT d'aller aux onglets : ils relisent le trousseau. `secret`
       * avale ses erreurs *(voir `stockage.ts`)* — un trousseau indisponible
       * ne retient pas l'écran ; la session sera alors à rouvrir.
       */
      await ouvrirSession(secretsDepuisReponse(session), secret);
      await memoriserCompte(
        { email: session.user.email, aUnMotDePasse: session.user.hasPassword },
        ordinaire,
      );
      router.replace(ONGLETS);
      // RI-7 — retour EXACT sur l'écran du « Je prends », si le compte a repris
      // la réservation. Après les onglets : l'accueil est la page sous la fiche,
      // le retour arrière y mène.
      const cible = await reprendreIntention(
        ordinaire,
        Date.now(),
        session.guestReservationsAttached,
      );
      // Les routes typées (générées par `expo start`) n'acceptent qu'un chemin
      // connu ; `reprendreIntention` ne rend que des routes de l'appli.
      if (cible) router.push(cible as Href);
    })();
  }, []);

  /*
   * F0.10 (RI-6) — dès le code vérifié, AVANT l'écran prénom : le serveur a
   * consommé le jeton. Attendre `surSession` le laisserait au trousseau si la
   * personne quitte sur l'écran prénom, et chaque « Je prends » suivant
   * prendrait un 401 pendant 24 h.
   */
  const surCodeVerifie = useCallback((session: auth.SessionResponse) => {
    if (!shouldForgetGuestToken(session)) return;
    jetonInvite.current = null;
    void oublierJetonInvite(secret);
  }, []);

  // Le bouton retour d'Android fait ce que fait « Retour » (design §2) : sans
  // lui, il quitterait l'application au lieu de revenir à l'accueil invité.
  useEffect(() => {
    if (vue.quoi !== 'connexion-invite') return undefined;
    const abonnement = BackHandler.addEventListener('hardwareBackPress', () => {
      setVue({ quoi: 'invite' });
      return true;
    });
    return () => abonnement.remove();
  }, [vue.quoi]);

  const ouvrirConnexionDepuisInvite = useCallback(() => {
    void jetonInviteRange(secret).then((j) => {
      jetonInvite.current = j;
    });
    setVue({ quoi: 'connexion-invite' });
  }, []);

  /*
   * F1.15 (D5) — `/?connexion=1` : une invitée qui vient de réserver depuis
   * une fiche (« Créer mon compte pour payer ») arrive directement sur
   * l'écran de connexion, pas sur l'accueil invité. Lu aussi quand l'écran
   * était déjà monté sous la fiche : la navigation ne le remonte pas, elle
   * change ses paramètres.
   */
  useEffect(() => {
    if (connexion !== '1' || vue.quoi !== 'invite') return;
    // Revue — consommé une fois : « Retour » depuis la connexion revient à
    // l'accueil invité ; sans ceci, le paramètre resté la rouvrirait aussitôt.
    router.setParams({ connexion: undefined });
    ouvrirConnexionDepuisInvite();
  }, [connexion, vue.quoi, ouvrirConnexionDepuisInvite]);

  if (vue.quoi === 'lecture') return <Attente />;

  if (vue.quoi === 'invite') {
    return (
      <AccueilInvite
        langue={screenLanguage(langue)}
        surCreerCompte={ouvrirConnexionDepuisInvite}
        surLangue={() => router.push('/langue')}
        surEconomie={() => router.push('/economie')}
      />
    );
  }

  const libellesInvite = GUEST_LABELS[screenLanguage(langue)];
  return (
    <EcranConnexion
      base={BASE}
      initialLanguage={langue}
      onLanguage={choisirLangue}
      onSession={surSession}
      onCodeVerified={surCodeVerifie}
      guestToken={lireJetonInvite}
      recuperation={{
        surEntree: () => router.push('/recuperation'),
        surSuivi: dossier ? () => router.push(`/recuperation/${dossier}`) : null,
      }}
      conditions={{
        surCgu: () => router.push('/juridique/cgu'),
        surConfidentialite: () => router.push('/juridique/confidentialite'),
      }}
      lienInvite={
        vue.quoi === 'connexion-invite'
          ? { libelle: libellesInvite.back, surAppui: () => setVue({ quoi: 'invite' }) }
          : { libelle: libellesInvite.continueAsGuest, surAppui: () => setVue({ quoi: 'invite' }) }
      }
      {...(vue.quoi === 'login' && vue.motif === 'perimee'
        ? ({ motif: 'session-expiree' } as const)
        : vue.quoi === 'login' && vue.motif === 'fermee'
          ? ({ motif: 'session-fermee' } as const)
          : {})}
    />
  );
}

/**
 * L'attente du trousseau — le wordmark, et rien d'autre.
 *
 * **Pas de tourniquet.** La lecture dure quelques millisecondes : une
 * animation de chargement n'aurait pas le temps de faire un tour, elle
 * produirait un clignotement. Et surtout, montrer l'écran d'adresse pour le
 * retirer un instant plus tard à quelqu'un qui a déjà une session est le
 * défaut que cette route existe pour éviter.
 */
function Attente() {
  return (
    <SafeAreaView style={styles.attente}>
      <Text style={styles.marque}>
        JP<Text style={styles.marqueSuite}> — Je prends</Text>
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // Ni couleur ni fonte écrites ici : elles viennent du thème, qui les lit
  // lui-même de `@jp/ui`. Un `#7C2D92` recopié dans une route serait le
  // premier à diverger le jour où la marque bouge.
  attente: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.fond,
  },
  marque: { fontFamily: SERIF, fontSize: 19, fontWeight: '600', color: PALETTE.identite },
  marqueSuite: { fontWeight: '400' },
});
