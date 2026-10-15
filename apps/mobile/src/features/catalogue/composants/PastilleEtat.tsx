/**
 * La pastille d'état d'un article — F1.7, design §1
 *
 * Grise « Brouillon », verte « En ligne », rouge « Épuisé » (calculé sur le
 * disponible), grise et barrée « Masqué ».
 */
import { StyleSheet, Text } from 'react-native';

import { PALETTE, RAYONS, ESPACE } from '../../../composants/theme.js';
import type { EtatAffiche } from '../etat-vue.js';
import type { LibellesArticle } from '../libelles.js';

export function PastilleEtat({
  l,
  etat,
}: {
  readonly l: LibellesArticle;
  readonly etat: EtatAffiche;
}) {
  const texte = { draft: l.brouillon, online: l.enLigne, sold_out: l.epuise, hidden: l.masque }[
    etat
  ];
  return (
    <Text
      style={[
        styles.pastille,
        etat === 'online' && styles.enLigne,
        etat === 'sold_out' && styles.epuise,
        etat === 'hidden' && styles.masque,
      ]}
    >
      {texte}
    </Text>
  );
}

const styles = StyleSheet.create({
  pastille: {
    alignSelf: 'flex-start',
    minHeight: 24,
    paddingHorizontal: ESPACE.s,
    paddingVertical: 3,
    borderRadius: RAYONS.pilule,
    overflow: 'hidden',
    fontSize: 12,
    fontWeight: '600',
    color: PALETTE.texteSecondaire,
    backgroundColor: PALETTE.fondBandeau,
  },
  enLigne: { color: PALETTE.succes, backgroundColor: PALETTE.fondSucces },
  epuise: { color: PALETTE.danger, backgroundColor: PALETTE.fondDanger },
  masque: { textDecorationLine: 'line-through' },
});
