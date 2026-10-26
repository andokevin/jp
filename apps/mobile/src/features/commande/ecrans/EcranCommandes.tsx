/**
 * F3.7 — « Mes commandes » : les plus récentes d'abord, un appui ouvre la
 * commande. F3.9 — le même écran sert « Commandes reçues » côté boutique
 * (titre, vide et avertissement passés par la route).
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { order } from '@jp/contracts';

import { MessageErreur } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import { montant, resume } from '../commande-vue.js';
import type { Lecture } from '../hooks/useCommande.js';
import type { LibellesCommande } from '../libelles.js';

export function EcranCommandes(props: {
  readonly l: LibellesCommande;
  readonly commandes: {
    readonly etat: Lecture<{ readonly items: readonly order.Order[] }>;
    readonly reessayer: () => void;
  };
  readonly surOuvrir: (id: string) => void;
  /** Absent dans un onglet : on n'en revient pas, on en change. */
  readonly surRetour?: () => void;
  /** F3.9 — « Commandes reçues ». */
  readonly titre?: string;
  readonly vide?: string;
  readonly avertissement?: string | null;
  readonly pourBoutique?: boolean;
}) {
  const { l } = props;
  const e = props.commandes.etat;
  return (
    <PageVerification
      titre={props.titre ?? l.liste}
      horsLigne={e.etat === 'horsLigne'}
      texteHorsLigne={l.horsLigne}
      {...(props.surRetour ? { surRetour: props.surRetour } : {})}
    >
      {props.avertissement ? (
        <Text style={styles.avertissement} accessibilityRole="alert">
          {props.avertissement}
        </Text>
      ) : null}
      {e.etat === 'chargement' ? (
        <View style={styles.fantome} accessibilityState={{ busy: true }} />
      ) : e.etat === 'erreur' || e.etat === 'horsLigne' ? (
        <View>
          {e.etat === 'erreur' ? <MessageErreur texte={l.erreur} /> : null}
          <Pressable
            onPress={props.commandes.reessayer}
            accessibilityRole="button"
            style={styles.cible}
          >
            <Text style={styles.lien}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : e.donnee.items.length === 0 ? (
        <Text style={styles.gris}>{props.vide ?? l.vide}</Text>
      ) : (
        e.donnee.items.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => props.surOuvrir(c.id)}
            accessibilityRole="link"
            style={styles.carte}
          >
            <View style={styles.rangee}>
              <Text style={styles.numero}>{order.formatNumero(c.number)}</Text>
              <Text style={styles.statut}>{l.statuts[c.status]}</Text>
            </View>
            <Text style={styles.texte} numberOfLines={1}>
              {props.pourBoutique ? resume(c) : `${c.shop.nom} · ${resume(c)}`}
            </Text>
            <View style={styles.rangee}>
              <Text style={styles.fort}>{montant(c.totalAriary)}</Text>
              {props.pourBoutique ? (
                // F3.14 — le marqueur informe, il ne segmente pas : une seule file.
                <Text style={[styles.pastille, c.origin === 'direct' && styles.pastilleDirect]}>
                  {l.origines[c.origin]}
                </Text>
              ) : null}
            </View>
          </Pressable>
        ))
      )}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  avertissement: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: PALETTE.texte,
    padding: 12,
    marginBottom: 12,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  carte: {
    gap: 4,
    padding: 16,
    marginBottom: 12,
    minHeight: 48,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  rangee: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  numero: { fontSize: 18, fontWeight: '800', color: PALETTE.texte },
  statut: { fontSize: 14, fontWeight: '600', color: PALETTE.identite },
  texte: { fontSize: 15, color: PALETTE.texte },
  fort: { fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  gris: { fontSize: 15, color: PALETTE.texteSecondaire },
  pastille: {
    fontSize: 13,
    fontWeight: '600',
    color: PALETTE.texteSecondaire,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
    overflow: 'hidden',
  },
  pastilleDirect: { color: PALETTE.identite },
  fantome: { height: 120, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  cible: { minHeight: 48, justifyContent: 'center' },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
});
