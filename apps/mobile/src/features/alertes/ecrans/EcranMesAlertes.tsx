/** V2-7 (F7.4) — « Mes alertes de retour » : chaque taille attendue, son état, et l'annulation. */
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { article } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import {
  BoutonSecondaire,
  EtatChargement,
  EtatErreur,
  EtatVide,
} from '../../../composants/etats.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { EtatMesAlertes } from '../hooks/useMesAlertes.js';
import type { LibellesAlertes } from '../libelles.js';
import { statutAlerte } from '../vue.js';

export function EcranMesAlertes(props: {
  readonly l: LibellesAlertes;
  readonly etat: EtatMesAlertes;
  readonly surArticle: (id: string) => void;
  readonly surAnnuler: (a: Extract<EtatMesAlertes, { etat: 'pret' }>['elements'][number]) => void;
  readonly surRelire: () => void;
  readonly surRetour: () => void;
}) {
  const { l, etat: e } = props;
  return (
    <PageVerification
      titre={l.mesAlertes}
      horsLigne={e.etat === 'erreur' && e.horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {e.etat === 'chargement' ? <EtatChargement texte={l.chargement} /> : null}
      {e.etat === 'erreur' ? (
        <EtatErreur
          texte={e.horsLigne ? l.horsLigne : l.erreur}
          horsLigne={e.horsLigne}
          reessayer={l.reessayer}
          surReessayer={props.surRelire}
        />
      ) : null}
      {e.etat === 'pret' && e.elements.length === 0 ? (
        <EtatVide titre={l.aucune} aide={l.aucuneAide} />
      ) : null}
      {e.etat === 'pret'
        ? e.elements.map((a) => {
            const s = statutAlerte(l, a);
            return (
              <View key={a.variantId} style={styles.ligne}>
                <Pressable
                  onPress={() => props.surArticle(a.article.id)}
                  accessibilityRole="link"
                  style={styles.article}
                >
                  {a.article.thumb ? (
                    <Image source={{ uri: a.article.thumb }} style={styles.vignette} />
                  ) : (
                    <View style={[styles.vignette, styles.sansImage]} />
                  )}
                  <View style={styles.textes}>
                    <Text style={styles.nom} numberOfLines={1}>
                      {a.article.name}
                    </Text>
                    <Text style={styles.gris}>{article.libelleVariante(a.size, a.color)}</Text>
                    <Text style={[styles.statut, s.vif && styles.vif]}>{s.texte}</Text>
                  </View>
                </Pressable>
                <BoutonSecondaire
                  libelle={l.nePlusPrevenir}
                  surAppui={() => props.surAnnuler(a)}
                  ton="neutre"
                />
              </View>
            );
          })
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
  article: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.m, minHeight: 56 },
  vignette: { width: 56, height: 56, borderRadius: RAYONS.carte },
  sansImage: { backgroundColor: PALETTE.fondBandeau },
  textes: { flex: 1, gap: 2 },
  nom: { fontSize: 16, fontWeight: '600', color: PALETTE.texte },
  gris: { fontSize: 14, color: PALETTE.texteSecondaire },
  statut: { fontSize: 14, fontWeight: '600', color: PALETTE.texteSecondaire },
  vif: { color: PALETTE.succes },
});
