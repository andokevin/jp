/**
 * V2-3 (F7.15) — « Mes abonnements » : une ligne par boutique suivie — le
 * nom, l'activité de la semaine, la cloche des promotions (R-Q6 : couper
 * sans se désabonner) et « Ne plus suivre ».
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import type { follow } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { UseMesAbonnements } from '../hooks/useMesAbonnements.js';
import type { LibellesAbonnements } from '../libelles.js';
import { activite } from '../vue.js';

export function EcranMesAbonnements(props: {
  readonly l: LibellesAbonnements;
  readonly liste: UseMesAbonnements;
  readonly surBoutique: (slug: string) => void;
  readonly surRetour: () => void;
}) {
  const { l, liste } = props;
  const e = liste.etat;
  const [annonce, setAnnonce] = useState<string | null>(null);

  const regler = async (f: follow.FollowedShop, on: boolean) => {
    const ok = await liste.regler(f, on);
    if (ok) {
      setAnnonce((on ? l.promosRetablies : l.promosCoupees).replace('{boutique}', f.boutique.nom));
    }
  };

  return (
    <PageVerification
      titre={l.mesAbonnements}
      horsLigne={e.etat === 'horsLigne'}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {annonce ? (
        <Text style={styles.annonce} accessibilityLiveRegion="polite">
          {annonce}
        </Text>
      ) : null}
      {e.etat === 'chargement' ? <Text style={styles.gris}>{l.chargement}</Text> : null}
      {e.etat === 'erreur' || e.etat === 'horsLigne' ? (
        <View style={styles.centre}>
          <Text style={styles.gris}>{e.etat === 'erreur' ? l.erreur : l.horsLigne}</Text>
          <Pressable onPress={liste.recharger} accessibilityRole="button" style={styles.action}>
            <Text style={styles.lien}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : null}
      {e.etat === 'pret' && e.elements.length === 0 ? (
        <View style={styles.vide}>
          <Text style={styles.fort}>{l.aucunAbonnement}</Text>
          <Text style={styles.gris}>{l.aucunAbonnementAide}</Text>
        </View>
      ) : null}
      {e.etat === 'pret'
        ? e.elements.map((f) => (
            <View key={f.boutique.id} style={styles.ligne}>
              <Pressable
                onPress={() => props.surBoutique(f.boutique.slug)}
                accessibilityRole="link"
                style={styles.textes}
              >
                <Text style={styles.nom} numberOfLines={1}>
                  {f.boutique.nom} ›
                </Text>
                <Text style={[styles.gris, f.newArticles > 0 && styles.actif]}>
                  {activite(l, f)}
                </Text>
              </Pressable>
              <View style={styles.reglages}>
                <View style={styles.cloche}>
                  <Text style={styles.petit}>
                    {f.promoNotifications ? l.promosOn : l.promosOff}
                  </Text>
                  <Switch
                    value={f.promoNotifications}
                    onValueChange={(on) => void regler(f, on)}
                    accessibilityLabel={`${f.boutique.nom} — ${l.promosOn}`}
                  />
                </View>
                <Pressable
                  onPress={() => void liste.nePlusSuivre(f)}
                  accessibilityRole="button"
                  accessibilityLabel={l.nePlusSuivreA11y.replace('{boutique}', f.boutique.nom)}
                  hitSlop={6}
                >
                  <Text style={styles.lien}>{l.nePlusSuivre}</Text>
                </Pressable>
              </View>
            </View>
          ))
        : null}
      {e.etat === 'pret' && e.curseur ? (
        <Pressable
          onPress={() => void liste.suite()}
          accessibilityRole="button"
          style={styles.action}
        >
          <Text style={styles.lien}>{l.voirPlus}</Text>
        </Pressable>
      ) : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  annonce: {
    padding: ESPACE.s,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
    color: PALETTE.texte,
    fontSize: 14,
  },
  centre: { alignItems: 'center', gap: ESPACE.s, paddingVertical: ESPACE.m },
  vide: { gap: ESPACE.s, paddingVertical: ESPACE.l },
  ligne: {
    paddingVertical: ESPACE.m,
    gap: ESPACE.s,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.bordure,
  },
  textes: { gap: 2, minHeight: 44, justifyContent: 'center' },
  nom: { fontSize: 16, fontWeight: '700', color: PALETTE.texte },
  fort: { fontSize: 16, fontWeight: '700', color: PALETTE.texte },
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  actif: { color: PALETTE.action, fontWeight: '600' },
  petit: { fontSize: 13, color: PALETTE.texteSecondaire },
  reglages: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cloche: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.s },
  action: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
});
