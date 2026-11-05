/**
 * V2-2 (F1.9) — le prix d'un article, partagé par la vignette et la fiche :
 * normal, ou remisé — le prix payé en premier (R-U2), le prix d'avant barré
 * à côté, la pastille « −23 % ». La remise vient du serveur (R-U9).
 */
import { StyleSheet, Text, View } from 'react-native';
import type { article } from '@jp/contracts';
import { COLORS } from '@jp/ui';

import { PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesVitrine } from '../libelles.js';
import { nombre, prixLu } from '../vue.js';

export function PrixArticle(props: {
  readonly l: LibellesVitrine;
  readonly prix: number;
  readonly promo: article.Promo | null;
  /** La fiche : plus grand. */
  readonly grand?: boolean;
}) {
  const { promo, grand } = props;
  return (
    <View style={styles.rangee} accessible accessibilityLabel={prixLu(props.l, props.prix, promo)}>
      <Text style={[styles.prix, grand && styles.prixGrand, promo && styles.prixRemise]}>
        {nombre(props.prix)} Ar
      </Text>
      {promo ? (
        <>
          <Text style={[styles.barre, grand && styles.barreGrand]}>
            {nombre(promo.originalPriceAriary)} Ar
          </Text>
          <View style={styles.pastille}>
            <Text style={styles.pastilleTexte}>−{promo.percent} %</Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  rangee: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
  prix: { fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  prixGrand: { fontSize: 20 },
  // Revue UX V2 (D-22) — un montant garde la couleur de l'argent (`amount`),
  // l'étiquette de promotion prend le framboise ; le rouge reste à l'alerte.
  prixRemise: { color: COLORS.amount },
  barre: {
    fontSize: 13,
    color: PALETTE.texteSecondaire,
    textDecorationLine: 'line-through',
  },
  barreGrand: { fontSize: 16 },
  pastille: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RAYONS.pilule,
    backgroundColor: PALETTE.action,
  },
  pastilleTexte: { fontSize: 12, fontWeight: '700', color: PALETTE.texteInverse },
});
