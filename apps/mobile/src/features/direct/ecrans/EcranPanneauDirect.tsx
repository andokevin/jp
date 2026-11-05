/**
 * V2-4a (F2.3, F2.4, F2.11, F2.14, F2.15) — le panneau du direct, côté
 * boutique : l'état et le chrono, « Passer en direct » / Pause / Terminer,
 * les articles de la soirée (« Montrer » met à l'écran, avec le disponible à
 * l'instant), les réservations, le chat avec modération ; terminé : le bilan.
 */
import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { live } from '@jp/contracts';
import { MIN_TAP_TARGET } from '@jp/ui';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { BoutonSecondaire, EtatChargement, EtatErreur } from '../../../composants/etats.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import { ChatDirect } from '../composants/ChatDirect.js';
import { PastilleDirect } from '../composants/PastilleDirect.js';
import type { UseDirectBoutique } from '../hooks/useDirectBoutique.js';
import type { LibellesDirect } from '../libelles.js';
import { chrono, resumeBilan } from '../vue.js';

export function EcranPanneauDirect(props: {
  readonly l: LibellesDirect;
  readonly panneau: UseDirectBoutique;
  readonly boutique: string;
  readonly montant: (n: number) => string;
  readonly surRetour: () => void;
}) {
  const { l, panneau: p } = props;
  const e = p.etat;
  const [maintenant, setMaintenant] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setMaintenant(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Revue UX V2 — un direct jamais lancé s'annule : la question, l'aide et le
  // bouton le disent, et le retrait (« Garder ») ne porte plus le même mot.
  const terminer = (demarre: boolean) =>
    demarre
      ? Alert.alert(l.terminerConfirmer, l.terminerAide, [
          { text: l.annuler, style: 'cancel' },
          { text: l.terminer, style: 'destructive', onPress: () => void p.arreter() },
        ])
      : Alert.alert(l.annulerDirectConfirmer, l.annulerDirectAide, [
          { text: l.garder, style: 'cancel' },
          { text: l.annulerDirect, style: 'destructive', onPress: () => void p.arreter() },
        ]);

  if (e.etat !== 'pret') {
    return (
      <PageVerification
        titre={l.mesDirects}
        horsLigne={e.etat === 'horsLigne'}
        texteHorsLigne={l.horsLigne}
        surRetour={props.surRetour}
      >
        {/* Revue UX V2 — hors ligne affichait « Chargement… » sans fin, et l'erreur sans « Réessayer ». */}
        {e.etat === 'chargement' ? (
          <EtatChargement texte={l.chargement} />
        ) : (
          <EtatErreur
            texte={e.etat === 'erreur' ? l.erreur : l.horsLigne}
            horsLigne={e.etat === 'horsLigne'}
            reessayer={l.reessayer}
            surReessayer={p.relire}
          />
        )}
      </PageVerification>
    );
  }
  const d = e.direct;
  const vivant = d.status === 'ongoing' || d.status === 'paused';

  return (
    <PageVerification
      titre={d.title}
      horsLigne={false}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      <View style={styles.entete}>
        <PastilleDirect l={l} statut={d.status} />
        {vivant ? <Text style={styles.chrono}>{chrono(d.startedAt, maintenant)}</Text> : null}
      </View>

      {d.status !== 'ended' ? (
        <View style={styles.actions}>
          {d.status !== 'ongoing' ? (
            <BoutonPrincipal
              libelle={d.status === 'paused' ? l.reprendre : l.demarrer}
              libelleAttente={l.demarrer}
              enCours={p.enCours}
              actif={!p.enCours}
              surAppui={() => void p.demarrer()}
            />
          ) : null}
          {/*
           * Revue UX V2 — deux boutons en contour : neutre pour la pause (elle
           * se reprend), rouge pour l'arrêt (il ne se reprend pas). Avant, deux
           * textes nus que rien ne désignait comme des boutons.
           */}
          <View style={styles.rangee}>
            {d.status === 'ongoing' ? (
              <View style={styles.moitie}>
                <BoutonSecondaire
                  libelle={l.pause}
                  ton="neutre"
                  actif={!p.enCours}
                  surAppui={() => void p.pause()}
                />
              </View>
            ) : null}
            <View style={styles.moitie}>
              <BoutonSecondaire
                libelle={d.startedAt ? l.terminer : l.annulerDirect}
                ton="danger"
                actif={!p.enCours}
                surAppui={() => terminer(d.startedAt !== null)}
              />
            </View>
          </View>
          {p.erreur ? <MessageErreur texte={p.erreur === 'erreur' ? l.erreur : p.erreur} /> : null}
        </View>
      ) : null}

      {vivant ? (
        <>
          <Text style={styles.note}>{l.videoFactice}</Text>
          <Text style={styles.fort}>
            {l.reservations(d.reservations.active, d.reservations.queued, d.reservations.consumed)}
          </Text>
        </>
      ) : null}

      {d.report ? <Bilan l={l} b={d.report} montant={props.montant} /> : null}

      <Text style={styles.sousTitre}>{l.articles(d.articles.length)}</Text>
      {d.articles.map((a) => (
        <LigneArticle
          key={a.id}
          l={l}
          a={a}
          aLecran={a.id === d.onscreenArticleId}
          vivant={vivant}
          montant={props.montant}
          surMontrer={() => void p.montrer(a.id === d.onscreenArticleId ? null : a.id)}
        />
      ))}

      {vivant || p.messages.length > 0 ? (
        <View style={styles.chat}>
          <ChatDirect
            l={l}
            messages={p.messages}
            boutique={props.boutique}
            peutEcrire={vivant}
            envoi={false}
            refus={null}
            surEnvoyer={async (t) => {
              try {
                await p.ecrire(t);
                return true;
              } catch {
                return false;
              }
            }}
            surModerer={(m) => void p.moderer(m)}
          />
        </View>
      ) : null}
    </PageVerification>
  );
}

function LigneArticle(props: {
  readonly l: LibellesDirect;
  readonly a: live.LiveArticle;
  readonly aLecran: boolean;
  readonly vivant: boolean;
  readonly montant: (n: number) => string;
  readonly surMontrer: () => void;
}) {
  const { l, a } = props;
  return (
    <View style={[styles.ligne, props.aLecran && styles.ligneEcran]}>
      {a.thumb ? (
        <Image source={{ uri: a.thumb }} style={styles.vignette} />
      ) : (
        <View style={[styles.vignette, styles.sansImage]} />
      )}
      <View style={styles.textes}>
        <Text style={styles.nom} numberOfLines={1}>
          {a.name}
        </Text>
        <Text style={[styles.gris, a.soldOut && styles.danger]}>
          {props.montant(a.priceAriary)} Ar · {l.disponibles(a.available)}
        </Text>
      </View>
      {props.vivant ? (
        <Pressable
          onPress={props.surMontrer}
          accessibilityRole="button"
          accessibilityState={{ selected: props.aLecran }}
          // Ce que fait l'appui, pas l'état affiché : « Retirer de l'écran ».
          accessibilityLabel={`${props.aLecran ? l.retirerEcran : l.montrer}, ${a.name}`}
          style={[styles.montrer, props.aLecran && styles.montrerActif]}
        >
          <Text style={[styles.montrerTexte, props.aLecran && styles.montrerTexteActif]}>
            {props.aLecran ? `● ${l.aLecran}` : l.montrer}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Bilan(props: {
  readonly l: LibellesDirect;
  readonly b: live.LiveReport;
  readonly montant: (n: number) => string;
}) {
  const { l, b } = props;
  const minutes = Math.round(b.durationS / 60);
  return (
    <View style={styles.bilan}>
      <Text style={styles.sousTitre}>{l.bilan}</Text>
      <Text style={styles.grand}>{resumeBilan(l, b, props.montant)}</Text>
      <Text style={styles.gris}>
        {l.duree} : {minutes} min · {l.expirees(b.expiredCount)}
      </Text>
      <Text style={styles.fort}>{l.invendus}</Text>
      {b.unsold.length === 0 ? (
        <Text style={styles.gris}>{l.toutPris}</Text>
      ) : (
        <>
          {b.unsold.map((x) => (
            <Text key={x.id} style={styles.gris}>
              · {x.name}
            </Text>
          ))}
          <Text style={styles.note}>{l.invendusAide}</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  entete: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.m },
  chrono: { fontSize: 18, fontWeight: '700', color: PALETTE.texte, fontVariant: ['tabular-nums'] },
  actions: { gap: ESPACE.s, marginTop: ESPACE.m },
  rangee: { flexDirection: 'row', gap: ESPACE.s },
  moitie: { flex: 1 },
  danger: { color: PALETTE.danger },
  note: {
    marginTop: ESPACE.s,
    padding: ESPACE.s,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
    fontSize: 14,
    color: PALETTE.texte,
  },
  fort: { marginTop: ESPACE.s, fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  grand: { fontSize: 22, fontWeight: '700', color: PALETTE.texte },
  sousTitre: { marginTop: ESPACE.m, fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  ligne: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.s,
    padding: ESPACE.s,
    marginTop: ESPACE.s,
    borderRadius: RAYONS.carte,
    borderWidth: 1.5,
    borderColor: PALETTE.bordure,
  },
  ligneEcran: { borderColor: PALETTE.danger },
  vignette: { width: 48, height: 48, borderRadius: RAYONS.carte },
  sansImage: { backgroundColor: PALETTE.fondBandeau },
  textes: { flex: 1, gap: 2 },
  nom: { fontSize: 15, fontWeight: '600', color: PALETTE.texte },
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  montrer: {
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: ESPACE.m,
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1.5,
    borderColor: PALETTE.action,
  },
  montrerActif: { backgroundColor: PALETTE.danger, borderColor: PALETTE.danger },
  montrerTexte: { fontSize: 14, fontWeight: '700', color: PALETTE.action },
  montrerTexteActif: { color: PALETTE.texteInverse },
  bilan: { gap: 4, marginTop: ESPACE.m },
  chat: { marginTop: ESPACE.l },
});
