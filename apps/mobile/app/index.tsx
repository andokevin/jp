/**
 * La route « / » — session au démarrage, puis authentification
 *
 * **Elle ne décide rien du parcours** : elle branche les écrans sur les trois
 * choses que seul le point d'entrée connaît — l'URL de l'API gravée à la
 * construction, le trousseau de l'appareil, et ce qui vient après.
 *
 * **C'est ici que le client API est enfin instancié** *(F0.2)*. Il ne l'était
 * nulle part : `ClientApi` existait depuis S8.3 sans un seul appelant, et le
 * jeton vivait dans un `useState`. Trois câblages en découlent, et leur ORDRE
 * est le sujet de ce fichier :
 *
 *   1. le jeton d'accès en mémoire, lu à chaque requête ;
 *   2. la rotation, qui le remplace sans que personne ne s'en aperçoive ;
 *   3. la file hors ligne, rejouée au retour du réseau avec les clés du geste.
 *
 * `baseApi(process.env)` est appelé au CHARGEMENT du module, volontairement.
 * Une URL manquante doit faire échouer le démarrage avec une phrase qui nomme
 * la variable, pas produire une application qui s'ouvre et échoue à la
 * première requête en accusant le réseau de la personne.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import {
  ACCOUNT_LABELS,
  BLOCK_LABELS,
  EMAIL_CHANGE_LABELS,
  DATA_SAVER_LABELS,
  GUEST_LABELS,
  PHONE_LABELS,
  guestTokenToAttach,
  LANGUAGE_LABELS,
  PROFILE_LABELS,
  screenLanguage,
  shouldForgetGuestToken,
  type ClientApi,
  type JetonEnCours,
  type StoredGuest,
} from '@jp/identite';
import type { auth } from '@jp/contracts';
import type { Language } from '@jp/i18n';

import { LIBELLES_ADRESSES } from '../src/features/livraison/index.js';
import { LIBELLES_PANIER } from '../src/features/panier/index.js';
import { LIBELLES_COMMANDE } from '../src/features/commande/index.js';
import {
  activerPush,
  ClientNotifications,
  LIBELLES_NOTIFICATIONS,
} from '../src/features/notifications/index.js';
import { EcranConnexion } from '../src/features/identite/index.js';
import { AccueilInvite } from '../src/features/invite/index.js';
import {
  AppareilsConnectes,
  BandeauCompte,
  BandeauEconomie,
  FournisseurCompte,
  useContexteCompte,
} from '../src/features/reglages/index.js';
import { PALETTE, SERIF } from '../src/composants/theme.js';
import { baseApi } from '../src/noyau/config.js';
import { useEconomie } from '../src/noyau/EconomieContexte.js';
import { useLangue } from '../src/noyau/LangueContexte.js';
import { CLES } from '../src/noyau/magasin.js';
import { FileEcritures, MagasinFileAppareil } from '../src/noyau/hors-ligne.js';
import { creerClientApi } from '../src/noyau/client-api.js';
import { ecouterReseau } from '../src/noyau/abonnements.js';
import {
  compteLocal,
  departDepuis,
  etatSession,
  fermerSession,
  memoriserCompte,
  ouvrirSession,
  secretsDepuisReponse,
  type CompteLocal,
} from '../src/noyau/session.js';
import { brancherSynchronisation } from '../src/noyau/synchronisation.js';
import { ordinaire, secret } from '../src/noyau/stockage.js';
import { jetonInviteRange, oublierJetonInvite, reprendreIntention } from '../src/noyau/invite.js';
import { lireDossier } from '../src/noyau/dossier.js';

const BASE = baseApi(process.env);
// En développement seulement : l'adresse réellement gravée, lisible dans le
// terminal d'Expo — la première chose à vérifier quand « pas de connexion ».
if (__DEV__) console.warn('[dev] API :', BASE);

/**
 * Les destinations de la route « / ».
 *
 * - `lecture` : on n'a pas encore lu le trousseau ;
 * - `invite` : F0.10, l'accueil sans compte (RI-1) ;
 * - `connexion-invite` : l'écran de connexion ouvert DEPUIS l'accueil invité
 *   — son lien devient « Retour » (design §2) ;
 * - `login`, `accueil`, `appareils` : se connecter, être entrée, gérer ses appareils.
 */
type Vue =
  | { readonly quoi: 'lecture' }
  | { readonly quoi: 'invite' }
  | { readonly quoi: 'connexion-invite' }
  | { readonly quoi: 'login'; readonly motif: 'aucune' | 'perimee' | 'fermee' }
  | { readonly quoi: 'accueil' }
  | { readonly quoi: 'appareils' };

export default function Accueil() {
  const [vue, setVue] = useState<Vue>({ quoi: 'lecture' });
  const [compte, setCompte] = useState<CompteLocal | null>(null);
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
   * Le jeton d'accès vit dans une RÉFÉRENCE, pas dans un état.
   *
   * `ClientApi` le lit à chaque requête, y compris depuis une requête partie
   * avant le dernier rendu. Un `useState` obligerait à reconstruire le client
   * à chaque rotation — donc à perdre, au passage, la rotation en vol qu'il
   * partage entre tous les appels. La référence, elle, est toujours à jour
   * sans que rien ne se remonte.
   */
  const jeton = useRef<JetonEnCours | null>(null);

  // F0.9 — le client est reconstruit quand le mode change : l'en-tête suit.
  const { actif: economieDonnees } = useEconomie();
  const client = useMemo(
    () => creerClientApi({ base: BASE, langue, economieDonnees, jeton }),
    [langue, economieDonnees],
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
      if (suite.quoi === 'accueil') {
        jeton.current = { token: suite.session.token, expiresAt: suite.session.expiresAt };
        setCompte(await compteLocal(ordinaire));
      }
      if (!vivant) return;
      // F0.10 (RI-1) — sans session, on OUVRE sur l'accueil invité : aucun mur
      // de connexion. Une session PÉRIMÉE ou FERMÉE, elle, garde l'écran de
      // connexion et sa phrase : cette personne a un compte, elle veut y revenir.
      if (suite.quoi === 'accueil') setVue({ quoi: 'accueil' });
      else if (suite.motif === 'aucune') setVue({ quoi: 'invite' });
      else setVue({ quoi: 'login', motif: suite.motif });
    })();
    return () => {
      vivant = false;
    };
  }, []);

  // ── F13.3 — la poussée, dès qu'une session est ouverte ────────────────────
  // Le jeton Expo peut changer : renvoyé à chaque arrivée sur l'accueil
  // (l'API le range une fois, sous cette session).
  useEffect(() => {
    if (vue.quoi !== 'accueil') return;
    void activerPush(
      new ClientNotifications({
        base: BASE,
        language: langue,
        token: () => jeton.current?.token ?? null,
      }),
    );
  }, [vue.quoi, langue]);

  // ── La file hors ligne, rejouée au retour du réseau ───────────────────────
  useEffect(() => {
    const file = new FileEcritures(new MagasinFileAppareil(ordinaire, CLES.fileEcritures));
    return brancherSynchronisation({ client, file, ecouterReseau });
  }, [client]);

  const surSession = useCallback((session: auth.SessionResponse) => {
    jeton.current = { token: session.token, expiresAt: session.expiresAt };
    const infos: CompteLocal = {
      email: session.user.email,
      aUnMotDePasse: session.user.hasPassword,
    };
    setCompte(infos);
    /*
     * Le rangement est lancé sans être attendu, et c'est assumé : `secret`
     * avale ses erreurs *(voir `stockage.ts`)*. Un trousseau indisponible —
     * certains Android sans verrouillage d'écran le refusent — ne doit pas
     * retenir l'écran. La conséquence est bornée : la session sera à rouvrir
     * au prochain lancement, jamais une application bloquée.
     */
    void ouvrirSession(secretsDepuisReponse(session), secret);
    void memoriserCompte(infos, ordinaire);
    setVue({ quoi: 'accueil' });
    // RI-7 — retour EXACT sur l'écran du « Je prends », si le compte a repris
    // la réservation. Après `setVue` : l'accueil est la page sous la fiche, le
    // retour arrière y mène.
    void reprendreIntention(ordinaire, Date.now(), session.guestReservationsAttached).then(
      (cible) => {
        // Les routes typées (générées par `expo start`) n'acceptent qu'un chemin
        // connu ; `reprendreIntention` ne rend que des routes de l'appli.
        if (cible) router.push(cible as Href);
      },
    );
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
  const { connexion } = useLocalSearchParams<{ connexion?: string }>();
  useEffect(() => {
    if (connexion !== '1' || vue.quoi !== 'invite') return;
    // Revue — consommé une fois : « Retour » depuis la connexion revient à
    // l'accueil invité ; sans ceci, le paramètre resté la rouvrirait aussitôt.
    router.setParams({ connexion: undefined });
    ouvrirConnexionDepuisInvite();
  }, [connexion, vue.quoi, ouvrirConnexionDepuisInvite]);

  /**
   * La session est morte pendant l'usage — rotation refusée.
   *
   * Les secrets ont déjà été effacés par `creerRafraichissement` ; il ne reste
   * qu'à choisir ce que l'écran de connexion dira. `reutilisation` est le seul
   * motif qui s'explique.
   */
  const surSessionPerdue = useCallback((motif: 'perimee' | 'reutilisation') => {
    jeton.current = null;
    setVue({ quoi: 'login', motif: motif === 'reutilisation' ? 'fermee' : 'perimee' });
  }, []);

  if (vue.quoi === 'lecture') return <Attente />;

  /** Le jeton est relu à chaque requête : la rotation F0.2 le remplace en place. */
  const accueil = (surAppareils: () => void) => (
    <AccueilProvisoire
      client={client}
      langue={langue}
      token={() => jeton.current?.token ?? null}
      compte={compte}
      surAppareils={surAppareils}
    />
  );

  if (vue.quoi === 'appareils') {
    // Sans compte mémorisé, l'écran de preuve ne saurait ni quoi proposer ni
    // où envoyer un code : on ne l'ouvre pas. Le cas ne se produit qu'après
    // une réinstallation partielle, et le repli est celui qui ne ment pas.
    if (!compte) return accueil(() => setVue({ quoi: 'accueil' }));
    return (
      <AppareilsConnectes
        client={client}
        language={screenLanguage(langue)}
        email={compte.email}
        aUnMotDePasse={compte.aUnMotDePasse}
        surRetour={() => setVue({ quoi: 'accueil' })}
        surSessionPerdue={surSessionPerdue}
      />
    );
  }

  if (vue.quoi === 'accueil') return accueil(() => setVue({ quoi: 'appareils' }));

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

/**
 * Ce qu'il y a APRÈS la connexion — pas encore écrit.
 *
 * Cet écran est un jalon, pas un début d'accueil : la vitrine, le catalogue et
 * le panier sont la tranche 1 *(F1.x)*. Il porte en attendant les entrées vers
 * « Mon compte » et « Appareils connectés » : la navigation par onglets n'existe pas encore,
 * et un écran livré sans aucun chemin pour l'atteindre est un écran que
 * personne ne verra jamais — recette comprise.
 */
function AccueilProvisoire({
  client,
  langue,
  token,
  compte,
  surAppareils,
}: {
  readonly client: ClientApi;
  readonly langue: Language;
  readonly token: () => string | null;
  readonly compte: CompteLocal | null;
  readonly surAppareils: () => void;
}) {
  // Un compteur de visites, incrémenté quand l'accueil PERD le focus : au
  // retour, le bandeau « Connexion lente » est remonté (clé changée).
  const [visite, setVisite] = useState(0);
  useFocusEffect(useCallback(() => () => setVisite((v) => v + 1), []));
  return (
    // Le bandeau « compte désactivé » (F0.11) est posé ici, au-dessus du
    // contenu, en attendant les onglets de la tranche 1 : il devra alors
    // monter au-dessus de CHAQUE onglet (design D-12).
    <FournisseurCompte
      base={BASE}
      language={langue}
      token={token}
      client={client}
      email={compte?.email ?? null}
      aUnMotDePasse={compte?.aUnMotDePasse ?? false}
    >
      <SafeAreaView style={styles.page} edges={['top']}>
        <RechargerAuRetour />
        <BandeauCompte surAnnuler={() => router.push('/compte/programmee')} />
        <BandeauEconomie
          // Remonté à chaque retour sur l'accueil : la confirmation « activée »
          // part à la navigation suivante, et la règle est relue (design §3).
          key={visite}
          langue={screenLanguage(langue)}
          surModifier={() => router.push('/economie')}
        />
        <View style={styles.jalon}>
          <Text style={styles.jalonTitre}>Session ouverte</Text>
          <Text style={styles.jalonTexte}>
            L’accueil arrive avec la tranche 1. Les deux secrets sont rangés dans le trousseau de
            l’appareil, et le jeton d’accès se renouvelle tout seul.
          </Text>
          <LienPanier langue={langue} />
          <LienCommandes langue={langue} />
          <LienNotifications langue={langue} />
          <LienProfil langue={langue} />
          <LienCompte langue={langue} />
          <LienLangue langue={langue} />
          <LienEconomie langue={langue} />
          <LienAdresses langue={langue} />
          <LienBoutique langue={langue} />
          <LienBlocages langue={langue} />
          <LienChangementEmail langue={langue} />
          <LienTelephone langue={langue} />
          <Pressable onPress={surAppareils} accessibilityRole="button" style={styles.jalonBouton}>
            <Text style={styles.jalonBoutonTexte}>Appareils connectés</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </FournisseurCompte>
  );
}

/**
 * Relit l'état du compte quand l'accueil reprend le focus.
 *
 * L'accueil a SON fournisseur, la pile `compte/` le sien : une désactivation
 * faite là-bas n'est pas vue ici. Relire au retour suffit tant qu'il n'y a que
 * ces deux arbres ; le jour des onglets, un seul fournisseur au-dessus des deux
 * remplacera ce composant. Le premier focus est sauté : le montage vient de
 * charger.
 */
function RechargerAuRetour() {
  const { compte } = useContexteCompte();
  const premier = useRef(true);
  const { reload } = compte;
  useFocusEffect(
    useCallback(() => {
      if (premier.current) {
        premier.current = false;
        return;
      }
      void reload();
    }, [reload]),
  );
  return null;
}

/**
 * L'entrée vers « Langue » (F0.8). Son libellé est BILINGUE (« Langue ·
 * Fiteny ») : c'est la porte de sortie de quelqu'un tombé dans une langue
 * qu'il ne lit pas, elle doit se reconnaître dans les deux.
 */
function LienLangue({ langue }: { readonly langue: Language }) {
  return (
    <Pressable
      onPress={() => router.push('/langue')}
      accessibilityRole="link"
      style={styles.lienCompte}
    >
      <Text style={styles.lienCompteTexte}>
        {LANGUAGE_LABELS[screenLanguage(langue)].languageEntry}
      </Text>
    </Pressable>
  );
}

/** L'entrée vers « Économie de données » (F0.9), sous « Langue · Fiteny ». */
function LienEconomie({ langue }: { readonly langue: Language }) {
  return (
    <Pressable
      onPress={() => router.push('/economie')}
      accessibilityRole="link"
      style={styles.lienCompte}
    >
      <Text style={styles.lienCompteTexte}>
        {DATA_SAVER_LABELS[screenLanguage(langue)].dataSaverTitle}
      </Text>
    </Pressable>
  );
}

/** L'entrée vers la pile « /boutique » (F1.1) : « Vendre sur JP », en attendant les onglets. */
function LienBoutique({ langue }: { readonly langue: Language }) {
  return (
    <Pressable
      onPress={() => router.push('/boutique')}
      accessibilityRole="link"
      style={styles.lienCompte}
    >
      <Text style={styles.lienCompteTexte}>
        {screenLanguage(langue) === 'mg' ? 'Hivarotra amin’ny JP' : 'Vendre sur JP'}
      </Text>
    </Pressable>
  );
}

/** L'entrée vers « Personnes bloquées » (F0.12), en attendant l'écran Réglages. */
function LienBlocages({ langue }: { readonly langue: Language }) {
  return (
    <Pressable
      onPress={() => router.push('/blocages')}
      accessibilityRole="link"
      style={styles.lienCompte}
    >
      <Text style={styles.lienCompteTexte}>{BLOCK_LABELS[screenLanguage(langue)].title}</Text>
    </Pressable>
  );
}

/** L'entrée vers « Changer mon email » (F0.15), en attendant l'écran Réglages. */
function LienChangementEmail({ langue }: { readonly langue: Language }) {
  return (
    <Pressable
      onPress={() => router.push('/changement-email')}
      accessibilityRole="link"
      style={styles.lienCompte}
    >
      <Text style={styles.lienCompteTexte}>
        {EMAIL_CHANGE_LABELS[screenLanguage(langue)].entry}
      </Text>
    </Pressable>
  );
}

/** L'entrée vers « Mon téléphone » (F0.16), en attendant la commande (F3.7). */
function LienTelephone({ langue }: { readonly langue: Language }) {
  return (
    <Pressable
      onPress={() => router.push('/telephone')}
      accessibilityRole="link"
      style={styles.lienCompte}
    >
      <Text style={styles.lienCompteTexte}>{PHONE_LABELS[screenLanguage(langue)].entry}</Text>
    </Pressable>
  );
}

/** L'entrée vers « Mon panier » (F3.1), en attendant les onglets de la tranche 1. */
function LienPanier({ langue }: { readonly langue: Language }) {
  return (
    <Pressable
      onPress={() => router.push('/panier')}
      accessibilityRole="link"
      style={styles.lienCompte}
    >
      <Text style={styles.lienCompteTexte}>{LIBELLES_PANIER[screenLanguage(langue)].entree}</Text>
    </Pressable>
  );
}

/** L'entrée vers la boîte de notifications (lot MVP 3). */
function LienNotifications({ langue }: { readonly langue: Language }) {
  return (
    <Pressable
      onPress={() => router.push('/notifications')}
      accessibilityRole="link"
      style={styles.lienCompte}
    >
      <Text style={styles.lienCompteTexte}>
        {LIBELLES_NOTIFICATIONS[screenLanguage(langue)].entree}
      </Text>
    </Pressable>
  );
}

/** L'entrée vers « Mes commandes » (F3.7), en attendant les onglets de la tranche 1. */
function LienCommandes({ langue }: { readonly langue: Language }) {
  return (
    <Pressable
      onPress={() => router.push('/commandes')}
      accessibilityRole="link"
      style={styles.lienCompte}
    >
      <Text style={styles.lienCompteTexte}>{LIBELLES_COMMANDE[screenLanguage(langue)].entree}</Text>
    </Pressable>
  );
}

/** L'entrée vers « Mes adresses » (F3.3), en attendant l'écran Réglages. */
function LienAdresses({ langue }: { readonly langue: Language }) {
  return (
    <Pressable
      onPress={() => router.push('/adresses')}
      accessibilityRole="link"
      style={styles.lienCompte}
    >
      <Text style={styles.lienCompteTexte}>{LIBELLES_ADRESSES[screenLanguage(langue)].entree}</Text>
    </Pressable>
  );
}

/** L'entrée vers « Mon profil » (F0.5), en attendant l'écran Réglages. */
function LienProfil({ langue }: { readonly langue: Language }) {
  return (
    <Pressable
      onPress={() => router.push('/profil')}
      accessibilityRole="link"
      style={styles.lienCompte}
    >
      <Text style={styles.lienCompteTexte}>
        {PROFILE_LABELS[screenLanguage(langue)].profileTitle}
      </Text>
    </Pressable>
  );
}

/** L'entrée vers « Mon compte », en attendant l'écran Réglages. */
function LienCompte({ langue }: { readonly langue: Language }) {
  const titre = ACCOUNT_LABELS[screenLanguage(langue)].accountTitle;
  return (
    <Pressable
      onPress={() => router.push('/compte')}
      accessibilityRole="link"
      style={styles.lienCompte}
    >
      <Text style={styles.lienCompteTexte}>{titre}</Text>
    </Pressable>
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
  page: { flex: 1, backgroundColor: PALETTE.fond },
  lienCompte: { minHeight: 48, justifyContent: 'center' },
  lienCompteTexte: { fontSize: 16, color: PALETTE.action, textDecorationLine: 'underline' },
  jalon: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 8,
    backgroundColor: PALETTE.fond,
  },
  jalonTitre: { fontSize: 22, fontWeight: '700', color: PALETTE.texte },
  jalonTexte: { fontSize: 16, lineHeight: 24, textAlign: 'center', color: PALETTE.texteSecondaire },
  jalonBouton: {
    marginTop: 16,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 24,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: PALETTE.bordure,
  },
  jalonBoutonTexte: { fontSize: 15, fontWeight: '600', color: PALETTE.texte },
});
