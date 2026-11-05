/** V2-4a (F2.1) — « Mes directs » : les vivants et à venir, puis les passés ; « Préparer un direct ». */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { live } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonPrincipal } from '../../../composants/champs.js';
import { ESPACE, PALETTE } from '../../../composants/theme.js';
import { PastilleDirect } from '../composants/PastilleDirect.js';
import type { EtatListeDirects } from '../hooks/useMesDirects.js';
import type { LibellesDirect } from '../libelles.js';

export function EcranMesDirects(props: {
  readonly l: LibellesDirect;
  readonly etat: EtatListeDirects<live.LiveSummaryPage>;
  readonly quand: (iso: string) => string;
  readonly surPreparer: () => void;
  readonly surOuvrir: (id: string) => void;
  readonly surRecharger: () => void;
  readonly surRetour: () => void;
}) {
  const { l, etat: e } = props;
  return (
    <PageVerification
      titre={l.mesDirects}
      horsLigne={e.etat === 'horsLigne'}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      <BoutonPrincipal
        libelle={l.preparer}
        libelleAttente={l.preparer}
        enCours={false}
        actif
        surAppui={props.surPreparer}
      />
      {e.etat === 'chargement' ? <Text style={styles.gris}>{l.chargement}</Text> : null}
      {e.etat === 'erreur' ? (
        <Pressable onPress={props.surRecharger} accessibilityRole="button" style={styles.action}>
          <Text style={styles.gris}>{l.erreur}</Text>
          <Text style={styles.lien}>{l.reessayer}</Text>
        </Pressable>
      ) : null}
      {e.etat === 'pret' && e.donnee.elements.length === 0 ? (
        <Text style={styles.gris}>{l.aucunDirect}</Text>
      ) : null}
      {e.etat === 'pret'
        ? e.donnee.elements.map((d) => (
            <Pressable
              key={d.id}
              onPress={() => props.surOuvrir(d.id)}
              accessibilityRole="button"
              style={styles.ligne}
            >
              <View style={styles.textes}>
                <Text style={styles.nom} numberOfLines={1}>
                  {d.title}
                </Text>
                <Text style={styles.gris}>
                  {props.quand(d.scheduledStartAt)} · {l.articles(d.articleCount)}
                </Text>
              </View>
              <PastilleDirect l={l} statut={d.status} />
            </Pressable>
          ))
        : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  ligne: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.m,
    paddingVertical: ESPACE.s,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.bordure,
  },
  textes: { flex: 1, gap: 2 },
  nom: { fontSize: 16, fontWeight: '600', color: PALETTE.texte },
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  action: { minHeight: 48, justifyContent: 'center', alignItems: 'center', gap: 4 },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
});
