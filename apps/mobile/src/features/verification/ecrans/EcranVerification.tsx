/**
 * Le parcours de vérification, d'un bout à l'autre — F0.6
 *
 * **Un seul écran, cinq visages.** Dépôt, passage de témoin, attente, reprise,
 * verdict : ce sont des états du même dossier, pas des routes. Une pile de
 * navigation obligerait à décider ce que fait le retour arrière au milieu d'une
 * vérification — et il n'y a pas de bonne réponse à cette question.
 *
 * **Ce qui décide n'est pas ici.** La vue vient de `viewOf` *(pur, testé)*, les
 * appels et la boucle courte du hook partagé. Cet écran ne fait que rendre —
 * c'est ce qui permet de vérifier le comportement sans téléphone.
 *
 * Les quatre états du design system y sont tous : chargement au premier appel,
 * erreur quand le serveur répond mal, **hors ligne qui garde le dernier état
 * connu**, et le « vide » qui est ici le formulaire de dépôt.
 */
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getLocales } from 'expo-localization';
import {
  refusalMessage,
  screenLanguage,
  VERIFICATION_LABELS,
  type ScreenLanguage,
  initialScreenLanguage,
} from '@jp/identite';
import type { Language } from '@jp/i18n';

import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { ESPACE, PALETTE } from '../../../composants/theme.js';
import { ordinaire } from '../../../noyau/stockage.js';
import { BadgeVerifie } from '../../../design/BadgeVerifie.js';
import { BlocStatut } from '../composants/blocs.js';
import { PageVerification, Ressort } from '../composants/cadre.js';
import { useVerification } from '../hooks/useVerification.js';
import { EcranDepot } from './EcranDepot.js';
import { EcranPassageTemoin } from './EcranPassageTemoin.js';

export function EcranVerification(props: {
  readonly base: string;
  readonly token: () => string | null;
  readonly initialLanguage?: Language;
  /** Retour vers le studio. Absent : pas de flèche — l'écran est alors la racine. */
  readonly onRetour?: () => void;
  /** « Mettre un article en vente », une fois la boutique vérifiée. */
  readonly onVendre?: () => void;
}) {
  const language: ScreenLanguage = useMemo(
    () =>
      screenLanguage(
        // F0.8 — sans langue donnée, la même décision que le fournisseur
        // (malgache pour un appareil en anglais, RL-2), pas celle d'un en-tête.
        props.initialLanguage ??
          initialScreenLanguage(
            getLocales().map((l) => l.languageTag),
            null,
          ),
      ),
    [props.initialLanguage],
  );
  const t = VERIFICATION_LABELS[language];

  const v = useVerification({
    base: props.base,
    language,
    token: props.token,
    // `ordinaire` et non `secret` : la préférence économie de données n'est pas
    // un secret — le trousseau est pour le jeton, et pour lui seul.
    magasin: ordinaire,
  });
  const { state, view } = v;

  /**
   * L'URL du prestataire, le temps d'un écran.
   *
   * Elle vit dans un état LOCAL et pas dans le dossier : c'est un droit au
   * porteur, elle ne doit ni survivre à l'écran, ni être rangée, ni repartir
   * dans une requête. Le hook l'oublie de son côté dès qu'on l'a ouverte.
   */
  const [temoin, setTemoin] = useState<string | null>(null);

  const deposer = useCallback(async () => {
    const url = await v.deposit();
    if (url) setTemoin(url);
  }, [v]);

  /**
   * Reprendre et recommencer passent **directement** au navigateur.
   *
   * Le passage de témoin n'est montré qu'au premier dépôt : quelqu'un qui
   * reprend une vérification interrompue vient de voir ces trois lignes, les
   * lui remontrer ajoute un appui entre elle et ce qu'elle cherche à finir.
   */
  const reprendre = useCallback(async () => {
    const url = await v.retry();
    if (url) v.openProvider(url);
  }, [v]);

  const partir = useCallback(() => {
    if (temoin) v.openProvider(temoin);
    setTemoin(null);
  }, [temoin, v]);

  const erreur = state.offline ? null : (state.failure?.message ?? null);

  // ── Le passage de témoin, dès qu'une session est ouverte ─────────────────
  if (temoin !== null) {
    return (
      <Cadre
        titre={t.handoffTitle}
        language={language}
        state={state}
        surRetour={() => setTemoin(null)}
      >
        <EcranPassageTemoin
          language={language}
          offline={state.offline}
          pending={state.pending}
          surDepart={partir}
          surPlusTard={() => setTemoin(null)}
        />
      </Cadre>
    );
  }

  // ── Chargement : le premier appel n'a pas encore répondu ─────────────────
  if (view === null && !state.offline && erreur === null) {
    return (
      <Cadre
        titre={t.statusTitle}
        language={language}
        state={state}
        {...(props.onRetour ? { surRetour: props.onRetour } : {})}
      >
        <Squelette />
      </Cadre>
    );
  }

  // ── Hors ligne SANS rien à montrer ───────────────────────────────────────
  //
  // Le cas « hors ligne AVEC un dernier état connu » n'est pas traité ici : il
  // tombe dans le rendu normal, en gris, sous le bandeau. C'est tout l'intérêt
  // de garder le statut dans le réducteur.
  if (view === null && state.offline) {
    return (
      <Cadre
        titre={t.statusTitle}
        language={language}
        state={state}
        {...(props.onRetour ? { surRetour: props.onRetour } : {})}
      >
        <BlocStatut
          ton="neutre"
          symbole="⌁"
          titre={t.offlineBanner}
          corps={t.offlineNeedsNetwork}
        />
        <Ressort />
        <BoutonPrincipal
          libelle={t.refreshButton}
          libelleAttente={t.waiting}
          enCours={false}
          actif={false}
          surAppui={() => void v.refresh()}
        />
      </Cadre>
    );
  }

  // ── Erreur serveur ───────────────────────────────────────────────────────
  if (view === null) {
    return (
      <Cadre
        titre={t.statusTitle}
        language={language}
        state={state}
        {...(props.onRetour ? { surRetour: props.onRetour } : {})}
      >
        <BlocStatut ton="alerte" symbole="⚠" titre={t.errorTitle} corps={t.errorBody} />
        <Ressort />
        <BoutonPrincipal
          libelle={t.errorButton}
          libelleAttente={t.waiting}
          enCours={state.pending}
          actif={!state.offline}
          surAppui={() => void v.refresh()}
        />
      </Cadre>
    );
  }

  // ── Le formulaire ────────────────────────────────────────────────────────
  if (view === 'depot') {
    return (
      <Cadre
        titre={t.depositTitle}
        language={language}
        state={state}
        {...(props.onRetour ? { surRetour: props.onRetour } : {})}
      >
        <EcranDepot
          language={language}
          msisdn={state.msisdn}
          holder={state.holder}
          pending={state.pending}
          offline={state.offline}
          erreur={erreur}
          actif={v.canDeposit}
          surMsisdn={(value) => v.dispatch({ type: 'setMsisdn', value })}
          surHolder={(value) => v.dispatch({ type: 'setHolder', value })}
          surEnvoi={() => void deposer()}
        />
      </Cadre>
    );
  }

  // ── Les quatre visages du statut ─────────────────────────────────────────
  const motif = refusalMessage(language, state.status?.motif ?? null, {
    // Le nom déclaré, jamais celui lu sur la pièce *(D3)*. Il rend le motif
    // actionnable : « le nom que vous avez indiqué (…) » se corrige, « les noms
    // diffèrent » ne se corrige pas.
    nom: state.status?.nomTitulaire ?? '',
    numero: state.status?.dossierId ?? '',
  });

  return (
    <Cadre
      titre={t.statusTitle}
      language={language}
      state={state}
      {...(props.onRetour ? { surRetour: props.onRetour } : {})}
    >
      {/*
       * Hors ligne, tout ce qui suit est grisé d'un cran : c'est le « dernier
       * état connu », pas l'état courant, et rien ne doit laisser croire qu'il
       * vient d'être rafraîchi.
       */}
      <View style={state.offline ? styles.perime : undefined}>
        {view === 'attente' || view === 'attente-longue' ? (
          <BlocStatut
            ton="preuve"
            symbole="⏳"
            titre={t.waitingTitle}
            corps={view === 'attente' ? t.waitingShort : t.waitingLong}
            enAttente={!state.offline}
          >
            <Text style={styles.pied}>
              {state.offline
                ? t.offlineKept
                : view === 'attente'
                  ? t.waitingFootShort
                  : t.waitingFootLong}
            </Text>
          </BlocStatut>
        ) : null}

        {view === 'reprise' ? (
          <BlocStatut ton="alerte" symbole="↻" titre={t.resumeTitle} corps={t.resumeBody} />
        ) : null}

        {view === 'refus' ? (
          <BlocStatut
            ton="alerte"
            symbole="✕"
            titre={t.refusedTitle}
            corps={motif ?? t.errorBody}
          />
        ) : null}

        {view === 'verifiee' ? (
          <BlocStatut ton="succes" symbole="✓" titre={t.verifiedTitle} corps={t.verifiedBody}>
            <BadgeVerifie taille="medium" langue={language} />
          </BlocStatut>
        ) : null}
      </View>

      {erreur ? <MessageErreur texte={erreur} /> : null}

      <Ressort />

      {/*
       * Un seul bouton à la fois, et parfois aucun : l'attente n'en a pas.
       * Proposer « Actualiser » pendant que la boucle courte tourne déjà
       * inviterait à appuyer sur un bouton qui ne sert à rien.
       */}
      {view === 'reprise' ? (
        <BoutonPrincipal
          libelle={t.resumeButton}
          libelleAttente={t.waiting}
          enCours={state.pending}
          actif={!state.offline && !state.pending}
          surAppui={() => void reprendre()}
        />
      ) : null}

      {view === 'refus' && v.canRetry ? (
        <BoutonPrincipal
          libelle={t.retryButton}
          libelleAttente={t.waiting}
          enCours={state.pending}
          actif={!state.offline && !state.pending}
          surAppui={() => void reprendre()}
        />
      ) : null}

      {view === 'verifiee' && props.onVendre ? (
        <BoutonPrincipal
          libelle={t.verifiedButton}
          libelleAttente={t.waiting}
          enCours={false}
          actif={true}
          surAppui={props.onVendre}
        />
      ) : null}
    </Cadre>
  );
}

/** Le cadre commun — évite de répéter six fois le bandeau et le titre. */
function Cadre({
  titre,
  language,
  state,
  surRetour,
  children,
}: {
  readonly titre: string;
  readonly language: ScreenLanguage;
  readonly state: { readonly offline: boolean; readonly status: unknown };
  readonly surRetour?: () => void;
  readonly children: React.ReactNode;
}) {
  const t = VERIFICATION_LABELS[language];
  return (
    <PageVerification
      titre={titre}
      horsLigne={state.offline}
      // Deux phrases pour deux situations : « la vérification demande du
      // réseau » quand il n'y a rien à montrer, « dernier état connu » quand
      // l'écran affiche quelque chose qui date.
      texteHorsLigne={state.status === null ? t.offlineNeedsNetwork : t.offlineBanner}
      {...(surRetour ? { surRetour } : {})}
    >
      {children}
    </PageVerification>
  );
}

/**
 * Le squelette du chargement.
 *
 * Des blocs gris à la forme de ce qui arrive, et pas un tourniquet centré :
 * sur un réseau lent, un tourniquet ne dit rien de ce qu'on attend, alors que
 * la silhouette prépare l'œil.
 */
function Squelette() {
  return (
    <View style={styles.squelette} accessibilityLabel="Chargement">
      <View style={[styles.os, { width: 84, height: 84, borderRadius: 20, alignSelf: 'center' }]} />
      <View style={[styles.os, { width: '60%', alignSelf: 'center' }]} />
      <View style={[styles.os, { width: '85%', alignSelf: 'center' }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  squelette: { marginTop: ESPACE.l, gap: 14 },
  os: { height: 18, borderRadius: 6, backgroundColor: PALETTE.fondBandeau },
  // L'opacité, pas une couleur de texte : elle vaut pour tout ce qu'elle
  // contient, y compris la vignette et le badge.
  perime: { opacity: 0.55 },
  pied: { marginTop: 2, fontSize: 12.5, color: PALETTE.texteSecondaire },
});
