/**
 * F1.11 — le contenu des onglets Directs, Avis et À propos (design §2),
 * et l'état d'une lecture (chargement, erreur, hors ligne, vide).
 */
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { storefront } from '@jp/contracts';

import { EtatErreur, EtatVide } from '../../../composants/etats.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import type { Lecture } from '../hooks/useVitrine.js';
import type { LibellesVitrine } from '../libelles.js';
import { depuis, nombre } from '../vue.js';

/** Chargement, erreur, hors ligne, vide ; sinon le contenu. */
export function EtatLecture<T>(props: {
  readonly l: LibellesVitrine;
  readonly lecture: Lecture<T>;
  readonly vide: (d: T) => boolean;
  readonly texteVide: string;
  readonly surReessayer: () => void;
  readonly children: (d: T) => ReactNode;
}) {
  const { l, lecture } = props;
  if (lecture.etat === 'chargement') {
    return (
      <View
        style={styles.squelettes}
        accessibilityRole="progressbar"
        accessibilityLabel={l.chargement}
      >
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.squelette} />
        ))}
      </View>
    );
  }
  if (lecture.etat !== 'pret') {
    // Revue UX V2 — la forme commune des échecs de lecture (`composants/etats`).
    return (
      <View style={styles.liste}>
        <EtatErreur
          texte={lecture.etat === 'horsLigne' ? l.pasDeConnexion : l.erreur}
          horsLigne={lecture.etat === 'horsLigne'}
          reessayer={l.reessayer}
          surReessayer={props.surReessayer}
        />
      </View>
    );
  }
  if (props.vide(lecture.donnee)) {
    return (
      <View style={styles.liste}>
        <EtatVide titre={props.texteVide} />
      </View>
    );
  }
  return <>{props.children(lecture.donnee)}</>;
}

const quand = (iso: string) => {
  const d = new Date(iso);
  const deux = (n: number) => String(n).padStart(2, '0');
  return `${deux(d.getDate())}/${deux(d.getMonth() + 1)} · ${deux(d.getHours())}:${deux(d.getMinutes())}`;
};

function LigneDirect(props: {
  readonly l: LibellesVitrine;
  readonly d: storefront.StorefrontLive;
  readonly surOuvrir?: (id: string) => void;
}) {
  const { d } = props;
  const enDirect = d.status === 'ongoing' || d.status === 'paused';
  const contenu = (
    <>
      <Text style={styles.sousTitre}>
        {enDirect ? props.l.enDirect : quand(d.scheduledStartAt)}
      </Text>
      <Text style={styles.texte}>{d.title}</Text>
    </>
  );
  // V2-4a — un direct s'ouvre : en cours, on le regarde ; à venir, on attend devant.
  return props.surOuvrir ? (
    <Pressable
      onPress={() => props.surOuvrir?.(d.id)}
      accessibilityRole="button"
      style={styles.ligne}
    >
      {contenu}
    </Pressable>
  ) : (
    <View style={styles.ligne} accessible>
      {contenu}
    </View>
  );
}

export function ListeDirects(props: {
  readonly l: LibellesVitrine;
  readonly d: storefront.StorefrontLives;
  /** V2-4a — ouvrir un direct (en cours ou à venir). */
  readonly surOuvrir?: (id: string) => void;
}) {
  const { l, d } = props;
  return (
    <View style={styles.liste}>
      {d.upcoming.length > 0 ? <Text style={styles.section}>{l.aVenir}</Text> : null}
      {d.upcoming.map((x) => (
        <LigneDirect
          key={x.id}
          l={l}
          d={x}
          {...(props.surOuvrir ? { surOuvrir: props.surOuvrir } : {})}
        />
      ))}
      {d.past.elements.length > 0 ? <Text style={styles.section}>{l.replays}</Text> : null}
      {d.past.elements.map((x) => (
        <LigneDirect key={x.id} l={l} d={x} />
      ))}
    </View>
  );
}

/** Revue — en pied de liste : la page suivante en cours, ou son échec et « Réessayer ». */
export function PiedSuite(props: {
  readonly l: LibellesVitrine;
  readonly enCours: boolean;
  readonly echec: boolean;
  readonly surReessayer: () => void;
}) {
  if (props.echec) {
    return (
      <View style={styles.centre}>
        <Text style={styles.gris}>{props.l.suiteEchouee}</Text>
        <Pressable onPress={props.surReessayer} accessibilityRole="button" style={styles.lien}>
          <Text style={styles.lienTexte}>{props.l.reessayer}</Text>
        </Pressable>
      </View>
    );
  }
  if (!props.enCours) return null;
  return (
    <View
      style={styles.centre}
      accessibilityRole="progressbar"
      accessibilityLabel={props.l.chargement}
    >
      <ActivityIndicator color={PALETTE.texteSecondaire} />
    </View>
  );
}

export function ListeAvis(props: {
  readonly l: LibellesVitrine;
  readonly avis: readonly storefront.StorefrontReview[];
}) {
  const { l } = props;
  return (
    <View style={styles.liste}>
      {props.avis.map((a) => (
        <View key={a.id} style={styles.ligne} accessible>
          <Text
            style={styles.etoiles}
            accessibilityLabel={l.surCinq.replace('{n}', String(a.note))}
          >
            {'★'.repeat(a.note)}
            {/* Revue UX V2 (R-Z1) — l'étoile vide est creuse : la forme change, pas seulement le gris. */}
            <Text style={styles.etoilesVides}>{'☆'.repeat(5 - a.note)}</Text>
          </Text>
          {a.text ? <Text style={styles.texte}>{a.text}</Text> : null}
          <Text style={styles.gris}>
            {a.authorName ?? l.acheteuseJp} · {quand(a.createdAt).split(' · ')[0]}
          </Text>
          {a.reply ? (
            <View style={styles.reponse}>
              <Text style={styles.sousTitre}>{l.reponseBoutique}</Text>
              <Text style={styles.texte}>{a.reply}</Text>
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export function APropos(props: {
  readonly l: LibellesVitrine;
  readonly h: storefront.StorefrontHeader;
}) {
  const { l, h } = props;
  return (
    <View style={styles.liste}>
      <Text style={styles.texte}>{h.description ?? l.sansPresentation}</Text>
      <Text style={styles.gris}>{depuis(l, h.createdAt)}</Text>
      {h.salesCount > 0 ? (
        <Text style={styles.gris}>{l.ventesHonorees.replace('{n}', nombre(h.salesCount))}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  liste: { gap: 12, padding: 16 },
  section: { fontSize: 13, fontWeight: '700', color: PALETTE.texteSecondaire, marginTop: 8 },
  ligne: { gap: 4, paddingVertical: 8, minHeight: 48 },
  sousTitre: { fontSize: 14, fontWeight: '700', color: PALETTE.texte },
  texte: { fontSize: 15, lineHeight: 21, color: PALETTE.texte },
  gris: { fontSize: 14, color: PALETTE.texteSecondaire },
  etoiles: { fontSize: 16, color: PALETTE.texte },
  // `bordure` sur blanc faisait 1,4:1 ; le gris secondaire tient 7:1.
  etoilesVides: { color: PALETTE.texteSecondaire },
  reponse: {
    marginLeft: 16,
    padding: 12,
    gap: 4,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  centre: { alignItems: 'center', gap: 8, padding: 32 },
  lien: { minHeight: 48, justifyContent: 'center' },
  lienTexte: { fontSize: 15, color: PALETTE.texte, textDecorationLine: 'underline' },
  squelettes: { gap: 12, padding: 16 },
  squelette: { height: 56, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
});
