/**
 * Lot MVP 3 — la boîte de notifications : la plus récente en haut, les non
 * lues marquées d'un point, l'appui ouvre l'écran concerné (la commande, le
 * fil de remise, l'article). Quatre états : chargement, vide, erreur, hors ligne.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { notification } from '@jp/contracts';

import { MessageErreur } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import type { UseNotifications } from '../hooks/useNotifications.js';
import type { LibellesNotifications } from '../libelles.js';
import { quand } from '../vue.js';

export function EcranNotifications(props: {
  readonly l: LibellesNotifications;
  readonly boite: UseNotifications;
  readonly surOuvrir: (n: notification.NotificationItem) => void;
  readonly surRetour: () => void;
}) {
  const { l, boite } = props;
  const e = boite.etat;
  return (
    <PageVerification
      titre={l.titre}
      horsLigne={e.etat === 'horsLigne'}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {e.etat === 'chargement' ? (
        <View style={styles.fantome} accessibilityState={{ busy: true }} />
      ) : e.etat === 'erreur' || e.etat === 'horsLigne' ? (
        <View>
          {e.etat === 'erreur' ? <MessageErreur texte={l.erreur} /> : null}
          <Pressable onPress={boite.reessayer} accessibilityRole="button" style={styles.cible}>
            <Text style={styles.lien}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : e.donnee.items.length === 0 ? (
        <Text style={styles.vide}>{l.vide}</Text>
      ) : (
        <View style={styles.colonne}>
          {e.donnee.unread > 0 ? (
            <Pressable onPress={boite.toutLire} accessibilityRole="button" style={styles.cible}>
              <Text style={[styles.lien, styles.droite]}>{l.toutLire}</Text>
            </Pressable>
          ) : null}
          {e.donnee.items.map((n) => (
            <Pressable
              key={n.id}
              onPress={() => {
                boite.ouvrir(n);
                props.surOuvrir(n);
              }}
              accessibilityRole={n.target ? 'link' : 'text'}
              accessibilityLabel={`${n.read ? '' : `${l.nonLue}, `}${n.title}. ${n.body}`}
              style={[styles.carte, !n.read && styles.carteNonLue]}
            >
              <View style={styles.entete}>
                {!n.read ? <View style={styles.point} /> : null}
                <Text style={[styles.titre, styles.flexible]}>{n.title}</Text>
                <Text style={styles.heure}>{quand(n.at, new Date(), l)}</Text>
              </View>
              <Text style={styles.corps}>{n.body}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: 8 },
  carte: {
    gap: 4,
    padding: 14,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  carteNonLue: { backgroundColor: PALETTE.fondIdentite },
  entete: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  point: { width: 8, height: 8, borderRadius: 4, backgroundColor: PALETTE.action },
  flexible: { flex: 1 },
  titre: { fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  heure: { fontSize: 12, color: PALETTE.texteSecondaire },
  corps: { fontSize: 14, lineHeight: 20, color: PALETTE.texte },
  vide: { fontSize: 15, color: PALETTE.texteSecondaire, textAlign: 'center', paddingVertical: 32 },
  fantome: { height: 320, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  cible: { minHeight: 48, justifyContent: 'center' },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
  droite: { textAlign: 'right' },
});
