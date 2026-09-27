/**
 * La langue de l'application — F0.8, la SEULE source de la langue courante
 *
 * **Ce fichier n'est pas exporté par `src/noyau/index.ts`** : il importe React
 * Native, le stockage et NetInfo, que `vitest` ne sait pas charger (même règle
 * que `stockage.ts`, `abonnements.ts`).
 *
 * Monté UNE fois, par `app/_layout.tsx`. Tous les écrans le lisent : un
 * changement de langue les re-rend tous au même instant (RL-5), et les
 * clients API reconstruits avec la nouvelle langue envoient le nouvel
 * `Accept-Language` — les erreurs du serveur suivent.
 *
 * Déroulé :
 *   1. **Montage** — lire le choix mémorisé (magasin ordinaire) ; sinon
 *      détecter depuis l'appareil (`initialScreenLanguage`, RL-2). Tant que la
 *      lecture n'a pas répondu (quelques ms), un fond uni : un premier écran
 *      dans la mauvaise langue, remplacé aussitôt, serait pire.
 *   2. **`choisir(l)`** — mémoriser, re-rendre, annoncer dans la NOUVELLE
 *      langue, puis envoyer au compte si une session est ouverte (RL-4).
 *   3. **L'envoi** — UN seul à la fois. S'il se termine alors que la personne
 *      a rechoisi entre-temps, il repart avec la dernière valeur : deux `PUT`
 *      en vol pourraient arriver dans le désordre et laisser le compte sur
 *      l'avant-dernière. `syncAfter` décide ensuite : fait, en attente du
 *      réseau, échoué, ou abandonné (401).
 *
 * L'attente est mémorisée (`jp.preference.langue.envoi`) : elle survit à la
 * fermeture. Elle porte l'**adresse du compte** pour lequel elle a été
 * posée — rejouée sur un autre compte (téléphone prêté, déconnexion puis
 * connexion de quelqu'un d'autre), elle écraserait la langue de ses factures.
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
import { getLocales } from 'expo-localization';
import {
  initialScreenLanguage,
  LANGUAGE_LABELS,
  LanguageClient,
  syncAfter,
  type LanguageSync,
  type ScreenLanguage,
} from '@jp/identite';
import { COLORS } from '@jp/ui';

import { ecouterPremierPlan, ecouterReseau } from './abonnements.js';
import { CLES } from './magasin.js';
import { compteLocal, etatSession } from './session.js';
import { ordinaire, secret } from './stockage.js';

export interface ValeurLangue {
  readonly langue: ScreenLanguage;
  readonly sync: LanguageSync;
  readonly choisir: (l: ScreenLanguage) => void;
  /** « Réessayer » après un échec d'envoi. */
  readonly reessayer: () => void;
}

const Contexte = createContext<ValeurLangue | null>(null);

export function FournisseurLangue({
  base,
  children,
}: {
  readonly base: string;
  readonly children: ReactNode;
}) {
  const [langue, setLangue] = useState<ScreenLanguage | null>(null);
  const [sync, setSync] = useState<LanguageSync>('idle');
  const courante = useRef<ScreenLanguage>('mg');
  const enVol = useRef(false);
  const syncCourant = useRef(sync);
  syncCourant.current = sync;

  /**
   * @param attenduPour l'identifiant du compte d'une attente mémorisée : si
   *        la session ouverte est celle d'un autre compte, on n'envoie rien.
   */
  const envoyer = useCallback(
    async (attenduPour?: string) => {
      if (enVol.current) return;
      const session = await etatSession(secret);
      const compte =
        session.quoi === 'ouverte' ? ((await compteLocal(ordinaire))?.email ?? null) : null;
      if (session.quoi !== 'ouverte' || (attenduPour !== undefined && attenduPour !== compte)) {
        // Pas de compte, ou pas le bon : rien à envoyer, rien à garder.
        setSync('idle');
        await ordinaire.effacer(CLES.langueEnvoi);
        return;
      }
      enVol.current = true;
      // L'attente est posée AVANT l'envoi, sans être AFFICHÉE : une ligne
      // « en attente du réseau » le temps d'un aller-retour réussi mentirait.
      await ordinaire.ecrire(CLES.langueEnvoi, compte ?? '');
      let envoyee: ScreenLanguage;
      let erreur: unknown | null;
      do {
        envoyee = courante.current;
        erreur = null;
        try {
          await new LanguageClient({ base, language: envoyee, token: () => session.token }).save(
            envoyee,
          );
        } catch (e) {
          erreur = e;
        }
        // Rechoisi pendant l'envoi : on renvoie la dernière valeur, sauf si
        // l'envoi a échoué — le suivant échouerait pareil.
      } while (erreur === null && envoyee !== courante.current);
      enVol.current = false;
      const suite = syncAfter(erreur);
      setSync(suite);
      if (suite === 'idle') await ordinaire.effacer(CLES.langueEnvoi);
      if (suite === 'failed') {
        AccessibilityInfo.announceForAccessibility(
          LANGUAGE_LABELS[courante.current].languageErrorSendFailed,
        );
      }
    },
    [base],
  );

  // ── 1. Montage ────────────────────────────────────────────────────────────
  useEffect(() => {
    let vivant = true;
    void Promise.all([ordinaire.lire(CLES.langue), ordinaire.lire(CLES.langueEnvoi)]).then(
      ([memorisee, attente]) => {
        if (!vivant) return;
        const l = initialScreenLanguage(
          getLocales().map((x) => x.languageTag),
          memorisee,
        );
        courante.current = l;
        setLangue(l);
        // Une attente restée à la fermeture repart — pour SON compte seulement.
        if (attente !== null) void envoyer(attente);
      },
    );
    return () => {
      vivant = false;
    };
  }, [envoyer]);

  // ── 3. Relancer une attente : retour du réseau, ou retour au premier plan
  // (un portail Wi-Fi fait échouer l'envoi sans que le réseau « revienne »).
  useEffect(() => {
    const relancer = () => {
      if (syncCourant.current === 'pending') void envoyer();
    };
    const finReseau = ecouterReseau({ onOffline: () => undefined, onOnline: relancer });
    const finPremierPlan = ecouterPremierPlan(relancer);
    return () => {
      finReseau();
      finPremierPlan();
    };
  }, [envoyer]);

  // ── 2. Choisir ────────────────────────────────────────────────────────────
  const choisir = useCallback(
    (l: ScreenLanguage) => {
      if (l === courante.current) return;
      courante.current = l;
      setLangue(l);
      void ordinaire.ecrire(CLES.langue, l);
      // L'annonce, dans la langue qu'on vient de choisir : c'est celle que la
      // personne veut entendre, et tout ce qui suit sera dans elle (design D-5).
      AccessibilityInfo.announceForAccessibility(LANGUAGE_LABELS[l].languageChangedA11y);
      void envoyer();
    },
    [envoyer],
  );

  const reessayer = useCallback(() => void envoyer(), [envoyer]);

  const valeur = useMemo(
    () => (langue === null ? null : { langue, sync, choisir, reessayer }),
    [langue, sync, choisir, reessayer],
  );

  // Un fond uni plutôt que `null` : expo-router veut un arbre monté dès le
  // premier rendu, et un écran noir d'un instant se voit.
  if (valeur === null) return <View style={{ flex: 1, backgroundColor: COLORS.background }} />;
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

/** Lève hors du fournisseur : une erreur de câblage, pas un état. */
export function useLangue(): ValeurLangue {
  const v = useContext(Contexte);
  if (v === null) throw new Error('useLangue() hors de <FournisseurLangue>.');
  return v;
}
