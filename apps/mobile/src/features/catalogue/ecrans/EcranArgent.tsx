/**
 * Lot MVP 6 — « Mon argent » : ce que JP doit à la boutique (DP-07 amendé,
 * compte unique). Trois montants — à verser, en attente, déjà versé — puis
 * les mouvements. Lecture seule : un versement s'inscrit côté JP.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { payment } from '@jp/contracts';
import { Offline } from '@jp/identite';

import { MessageErreur } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import { libelleMouvement, montantArgent } from '../argent-vue.js';
import type { Charge } from '../hooks/useCatalogue.js';
import type { LibellesArticle } from '../libelles.js';

export function EcranArgent(props: {
  readonly l: LibellesArticle;
  readonly argent: { readonly etat: Charge<payment.ShopMoney>; readonly recharger: () => void };
  readonly date: (iso: string) => string;
  readonly surRetour: () => void;
}) {
  const { l } = props;
  const e = props.argent.etat;
  return (
    <PageVerification
      titre={l.argent}
      horsLigne={e.etat === 'erreur' && e.erreur instanceof Offline}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {e.etat === 'chargement' ? (
        <View style={styles.fantome} accessibilityState={{ busy: true }} />
      ) : e.etat === 'erreur' ? (
        <View>
          <MessageErreur texte={e.erreur instanceof Offline ? l.horsLigne : l.erreurInconnue} />
          <Pressable
            onPress={props.argent.recharger}
            accessibilityRole="button"
            style={styles.cible}
          >
            <Text style={styles.lien}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.colonne}>
          <View style={[styles.carte, styles.carteForte]}>
            <Text style={styles.petit}>{l.argentDisponible}</Text>
            <Text style={styles.grand} selectable>
              {montantArgent(e.donnee.availableAriary)}
            </Text>
            <Text style={styles.petit}>{l.argentDisponibleAide}</Text>
          </View>
          <View style={styles.rangee}>
            <View style={[styles.carte, styles.flexible]}>
              <Text style={styles.petit}>{l.argentAttente}</Text>
              <Text style={styles.moyen}>{montantArgent(e.donnee.pendingAriary)}</Text>
              <Text style={styles.petit}>{l.argentAttenteAide}</Text>
            </View>
            <View style={[styles.carte, styles.flexible]}>
              <Text style={styles.petit}>{l.argentVerse}</Text>
              <Text style={styles.moyen}>{montantArgent(e.donnee.paidOutAriary)}</Text>
            </View>
          </View>
          <Text style={styles.petit}>{l.argentInfo}</Text>

          <Text style={styles.titre} accessibilityRole="header">
            {l.argentMouvements}
          </Text>
          {e.donnee.movements.length === 0 ? (
            <Text style={styles.petit}>{l.argentAucun}</Text>
          ) : (
            e.donnee.movements.map((m) => (
              <View key={m.id} style={styles.ligne}>
                <View style={styles.flexible}>
                  <Text style={styles.texte}>{libelleMouvement(m, l)}</Text>
                  <Text style={styles.petit}>{props.date(m.at)}</Text>
                </View>
                <Text style={[styles.texte, m.amountAriary < 0 && styles.negatif]}>
                  {montantArgent(m.amountAriary, true)}
                </Text>
              </View>
            ))
          )}
        </View>
      )}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: 12 },
  rangee: { flexDirection: 'row', gap: 12 },
  flexible: { flex: 1 },
  carte: {
    gap: 4,
    padding: 14,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  carteForte: { backgroundColor: PALETTE.fondSucces, borderColor: PALETTE.succes },
  grand: { fontSize: 30, fontWeight: '800', color: PALETTE.texte },
  moyen: { fontSize: 18, fontWeight: '700', color: PALETTE.texte },
  titre: { fontSize: 16, fontWeight: '700', color: PALETTE.texte, marginTop: 8 },
  texte: { fontSize: 15, color: PALETTE.texte },
  negatif: { color: PALETTE.texteSecondaire },
  petit: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.bordure,
  },
  fantome: { height: 240, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  cible: { minHeight: 48, justifyContent: 'center' },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
});
