/**
 * Le mode économie de données — F0.9, la seule source de la préférence
 *
 * Non exporté par `src/noyau/index.ts` (React Native, stockage, NetInfo).
 * Monté une fois par `app/_layout.tsx`, sous celui de la langue.
 *
 * Ce qu'il tient :
 *   · `actif` — lu au montage dans le magasin ordinaire (RE-2 : avant toute
 *     connexion) ; écrit à chaque bascule, sous la même clé que lisaient déjà
 *     les écrans F0.1, F0.6, F0.11 et F0.5 (`CLES.economieDonnees`) ;
 *   · `lent` — NetInfo, par `isSlowNetwork` (RE-5) ;
 *   · le silence du bandeau (RE-4), mémorisé ;
 *   · la copie sur le compte (RE-6) : envoyée quand la dernière copie
 *     réussie POUR CE COMPTE (`syncStamp`) n'est pas la valeur courante — au
 *     montage, au retour du réseau, au retour au premier plan, après une
 *     bascule. Un seul envoi en vol, relancé si la valeur a changé entre-temps.
 *
 * **Plus simple que la langue, exprès.** Pas de drapeau d'attente : la marque
 * de la dernière copie réussie SUFFIT à savoir s'il reste quelque chose à
 * envoyer, et elle est liée au compte — la question du téléphone prêté ne se
 * pose pas.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import {
  DATA_SAVER_BANNER_SILENCE_MS,
  DataSaverClient,
  isSlowNetwork,
  LANGUAGE_LABELS,
  needsSync,
  syncAfter,
  syncStamp,
  type LanguageSync,
} from '@jp/identite';
import { COLORS } from '@jp/ui';

import { ecouterPremierPlan } from './abonnements.js';
import { useLangue } from './LangueContexte.js';
import { CLES } from './magasin.js';
import { estEnLigne } from './reseau.js';
import { compteLocal, etatSession } from './session.js';
import { ordinaire, secret } from './stockage.js';

export interface ValeurEconomie {
  readonly actif: boolean;
  readonly lent: boolean;
  readonly horsLigne: boolean;
  /** État de la copie sur le compte, pour l'écran : mêmes valeurs que la langue. */
  readonly sync: LanguageSync;
  /** Échéance du silence du bandeau (ms), ou `null`. */
  readonly tuJusquA: number | null;
  readonly basculer: (actif: boolean) => void;
  readonly taireBandeau: () => void;
  readonly reessayer: () => void;
}

const Contexte = createContext<ValeurEconomie | null>(null);

export function FournisseurEconomie({
  base,
  children,
}: {
  readonly base: string;
  readonly children: ReactNode;
}) {
  const [actif, setActif] = useState(false);
  const [pret, setPret] = useState(false);
  const [lent, setLent] = useState(false);
  const [horsLigne, setHorsLigne] = useState(false);
  const [sync, setSync] = useState<LanguageSync>('idle');
  const [tuJusquA, setTuJusquA] = useState<number | null>(null);
  const courant = useRef(false);
  const enVol = useRef(false);
  // La langue des annonces : ce fournisseur est monté SOUS celui de la langue.
  const { langue } = useLangue();
  const langueCourante = useRef(langue);
  langueCourante.current = langue;

  const synchroniser = useCallback(async () => {
    // Le verrou est posé AVANT le premier `await` : posé après, deux appels
    // simultanés (montage puis bascule) passaient tous les deux, et deux `PUT`
    // en parallèle pouvaient laisser le compte sur l'ancienne valeur alors que
    // la marque locale disait « copié » (défaut trouvé en revue).
    if (enVol.current) return;
    enVol.current = true;
    let erreur: unknown = null;
    try {
      const session = await etatSession(secret);
      const compte =
        session.quoi === 'ouverte' ? ((await compteLocal(ordinaire))?.email ?? null) : null;
      if (session.quoi !== 'ouverte' || compte === null) {
        setSync('idle');
        return;
      }
      if (!needsSync(compte, courant.current, await ordinaire.lire(CLES.economieSynchro))) {
        setSync('idle');
        return;
      }
      // On relance tant que la valeur a CHANGÉ pendant l'envoi — et non tant
      // que la marque relue diffère : `ordinaire.ecrire` avale ses erreurs
      // (disque plein), la marque resterait l'ancienne, et la boucle renverrait
      // le même `PUT` en rafale jusqu'au limiteur (défaut trouvé en revue).
      let envoye: boolean;
      do {
        envoye = courant.current;
        await new DataSaverClient({ base, token: () => session.token }).save(envoye);
        await ordinaire.ecrire(CLES.economieSynchro, syncStamp(compte, envoye));
      } while (courant.current !== envoye);
    } catch (e) {
      erreur = e;
    } finally {
      enVol.current = false;
    }
    const suite = syncAfter(erreur);
    setSync(suite);
    // Les états d'envoi s'annoncent (design §6) : la ligne d'état n'est pas une
    // région vivante, pour ne pas être lue deux fois.
    if (suite === 'pending')
      AccessibilityInfo.announceForAccessibility(
        LANGUAGE_LABELS[langueCourante.current].languagePendingOffline,
      );
    if (suite === 'failed')
      AccessibilityInfo.announceForAccessibility(
        LANGUAGE_LABELS[langueCourante.current].languageErrorSendFailed,
      );
  }, [base]);

  // ── Montage ───────────────────────────────────────────────────────────────
  useEffect(() => {
    let vivant = true;
    void Promise.all([
      ordinaire.lire(CLES.economieDonnees),
      ordinaire.lire(CLES.economieSilence),
    ]).then(([valeur, silence]) => {
      if (!vivant) return;
      courant.current = valeur === 'true';
      setActif(courant.current);
      const n = silence === null ? Number.NaN : Number(silence);
      setTuJusquA(Number.isFinite(n) ? n : null);
      setPret(true);
      void synchroniser();
    });
    return () => {
      vivant = false;
    };
  }, [synchroniser]);

  // ── Le réseau : en ligne ? lent ? Et relancer la copie au retour ──────────
  useEffect(() => {
    let etaitHorsLigne = false;
    const fin = NetInfo.addEventListener((etat) => {
      const enLigne = estEnLigne(etat);
      setHorsLigne(!enLigne);
      setLent(
        isSlowNetwork({
          type: etat.type,
          details:
            etat.type === 'cellular'
              ? { cellularGeneration: etat.details?.cellularGeneration ?? null }
              : null,
        }),
      );
      if (enLigne && etaitHorsLigne) void synchroniser();
      etaitHorsLigne = !enLigne;
    });
    const finPremierPlan = ecouterPremierPlan(() => void synchroniser());
    return () => {
      fin();
      finPremierPlan();
    };
  }, [synchroniser]);

  const basculer = useCallback(
    (v: boolean) => {
      if (v === courant.current) return;
      courant.current = v;
      setActif(v);
      void ordinaire.ecrire(CLES.economieDonnees, v ? 'true' : 'false');
      void synchroniser();
    },
    [synchroniser],
  );

  const taireBandeau = useCallback(() => {
    const fin = Date.now() + DATA_SAVER_BANNER_SILENCE_MS;
    setTuJusquA(fin);
    void ordinaire.ecrire(CLES.economieSilence, String(fin));
  }, []);

  const reessayer = useCallback(() => void synchroniser(), [synchroniser]);

  const valeur = useMemo(
    () => ({ actif, lent, horsLigne, sync, tuJusquA, basculer, taireBandeau, reessayer }),
    [actif, lent, horsLigne, sync, tuJusquA, basculer, taireBandeau, reessayer],
  );

  // Rien tant que la préférence n'est pas lue : un premier écran chargé en
  // pleine qualité puis basculé aurait déjà dépensé ce qu'on voulait garder.
  if (!pret) return <View style={{ flex: 1, backgroundColor: COLORS.background }} />;
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useEconomie(): ValeurEconomie {
  const v = useContext(Contexte);
  if (v === null) throw new Error('useEconomie() hors de <FournisseurEconomie>.');
  return v;
}
