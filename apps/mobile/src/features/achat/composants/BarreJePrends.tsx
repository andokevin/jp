/**
 * F1.15 — le bas de la fiche (design §1) : « Je prends », fixé et toujours
 * visible, ou le motif qui le remplace quand l'achat est fermé. Sous le
 * bouton, pour l'invitée seulement, la ligne de F0.10.
 */
import { StyleSheet, Text, View } from 'react-native';
import type { storefront } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

import { BoutonPrincipal } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { IndicationJePrends } from '../../invite/composants/IndicationJePrends.js';
import { basDeFiche } from '../fiche.js';
import type { LibellesAchat } from '../libelles.js';

export function BarreJePrends(props: {
  readonly l: LibellesAchat;
  readonly langue: ScreenLanguage;
  readonly fiche: storefront.ArticlePublic;
  readonly invitee: boolean;
  /** Revue — la session pas encore lue : le bouton attend (compte ou invitée ?). */
  readonly pret: boolean;
  /**
   * Revue — une réservation vivante sur cet article : la retrouver passe
   * AVANT tout le reste. Sa propre réservation rend la fiche « épuisée ».
   */
  readonly reservationVivante: boolean;
  readonly surJePrends: () => void;
}) {
  const { l } = props;
  const quoi = props.reservationVivante ? 'reservation' : basDeFiche(props.fiche);
  if (quoi === 'rien') return null;
  return (
    <View style={styles.barre}>
      {quoi === 'bouton' || quoi === 'reservation' ? (
        <>
          <BoutonPrincipal
            libelle={quoi === 'reservation' ? l.voirMaReservation : l.jePrends}
            libelleAttente={l.unInstant}
            enCours={!props.pret}
            actif={props.pret}
            surAppui={props.surJePrends}
          />
          <IndicationJePrends invite={props.invitee} langue={props.langue} />
        </>
      ) : (
        <View style={styles.motif} accessibilityRole="text">
          <Text style={styles.texte}>
            {quoi === 'direct' ? l.enDirectSeulement : l.encaissementFermeFiche}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  barre: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: PALETTE.bordure,
    backgroundColor: PALETTE.fond,
  },
  motif: { padding: 12, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  texte: { fontSize: 15, lineHeight: 21, color: PALETTE.texte },
});
