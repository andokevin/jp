/** V2-10 (F7.22, F7.23) — « Mes promotions » : en cours et programmées d'abord, leurs résultats. */
import { StyleSheet, Text, View } from 'react-native';

import { PageVerification } from '../../verification/composants/cadre.js';
import {
  BoutonSecondaire,
  EtatChargement,
  EtatErreur,
  EtatVide,
} from '../../../composants/etats.js';
import { BoutonPrincipal } from '../../../composants/champs.js';
import { ESPACE, PALETTE } from '../../../composants/theme.js';
import type { UsePromotions } from '../hooks/usePromotions.js';
import type { LibellesPromotion } from '../libelles.js';
import { arretable, dateCourte, libelleOffre, montantAr } from '../vue.js';

export function EcranPromotions(props: {
  readonly l: LibellesPromotion;
  readonly p: UsePromotions;
  readonly surNouvelle: () => void;
  readonly surRetour: () => void;
}) {
  const { l, p } = props;
  const e = p.etat;
  return (
    <PageVerification
      titre={l.titre}
      horsLigne={e.etat === 'erreur' && e.horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      <BoutonPrincipal
        libelle={l.nouvelle}
        libelleAttente={l.nouvelle}
        enCours={false}
        actif
        surAppui={props.surNouvelle}
      />
      {e.etat === 'chargement' ? <EtatChargement texte={l.chargement} /> : null}
      {e.etat === 'erreur' ? (
        <EtatErreur
          texte={e.horsLigne ? l.horsLigne : l.erreur}
          horsLigne={e.horsLigne}
          reessayer={l.reessayer}
          surReessayer={p.lire}
        />
      ) : null}
      {e.etat === 'pret' && e.elements.length === 0 ? (
        <EtatVide titre={l.aucune} aide={l.aucuneAide} />
      ) : null}
      {e.etat === 'pret'
        ? e.elements.map((x) => (
            <View key={x.id} style={styles.ligne}>
              <View style={styles.entete}>
                <Text style={styles.offre}>
                  {libelleOffre(l, x)} · {l.perimetres[x.scope]}
                  {x.minTier ? ` · ${l.reservee(x.minTier.name)}` : ''}
                </Text>
                <Text style={[styles.statut, x.status === 'active' && styles.vif]}>
                  {l.statuts[x.status]}
                </Text>
              </View>
              <Text style={styles.gris}>
                {l.periode(dateCourte(l, x.startsAt), dateCourte(l, x.endsAt))}
                {x.status === 'active' && x.type !== 'free_shipping'
                  ? ` · ${l.articlesPoses(x.articleCount)}`
                  : ''}
              </Text>
              <Text style={styles.gris}>
                {l.resultats(
                  x.results.notified,
                  x.results.opened,
                  x.results.orders,
                  montantAr(x.results.salesAriary),
                )}
              </Text>
              {arretable(x) ? (
                <BoutonSecondaire
                  libelle={l.arreter}
                  ton="danger"
                  surAppui={() => void p.arreter(x.id)}
                />
              ) : null}
            </View>
          ))
        : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  ligne: {
    gap: ESPACE.xs,
    paddingVertical: ESPACE.s,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.bordure,
  },
  entete: { flexDirection: 'row', justifyContent: 'space-between', gap: ESPACE.s },
  offre: { flex: 1, fontSize: 16, fontWeight: '700', color: PALETTE.texte },
  statut: { fontSize: 14, fontWeight: '600', color: PALETTE.texteSecondaire },
  vif: { color: PALETTE.succes },
  gris: { fontSize: 14, color: PALETTE.texteSecondaire },
});
