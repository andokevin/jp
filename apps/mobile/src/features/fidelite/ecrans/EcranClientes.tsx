/**
 * V2-11 (F7.5) — « Mes clientes » : par rang, meilleures du mois ou
 * récentes ; filtre par palier et « inactives ». En dessous de cinq
 * clientes, un message, pas un palmarès (R-R6). La phrase du calcul est
 * toujours affichée (R-R3).
 */
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { MIN_TAP_TARGET } from '@jp/ui';
import { loyalty } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import {
  BoutonSecondaire,
  EtatChargement,
  EtatErreur,
  EtatVide,
} from '../../../composants/etats.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import { Puces } from '../../promotion/index.js';
import type { UseClientes } from '../hooks/useClientes.js';
import type { LibellesFidelite } from '../libelles.js';
import { dateCourte, montantAr } from '../vue.js';

export function EcranClientes(props: {
  readonly l: LibellesFidelite;
  readonly c: UseClientes;
  /** Les paliers, pour le filtre ; vide : pas de filtre par palier. */
  readonly paliers: readonly loyalty.Tier[];
  readonly surCliente: (id: string) => void;
  readonly surPaliers: () => void;
  readonly surRetour: () => void;
}) {
  const { l, c } = props;
  const e = c.etat;
  const starting = e.etat === 'pret' && e.liste.starting;
  return (
    <PageVerification
      titre={l.titre}
      horsLigne={e.etat === 'erreur' && e.horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      <BoutonSecondaire libelle={l.paliers} surAppui={props.surPaliers} />
      <Text style={styles.gris}>{l.phrase}</Text>
      {starting ? null : (
        <>
          <Puces
            titre=""
            valeur={c.filtres.tri}
            choix={(['rang', 'mois', 'recentes'] as const).map((t) => ({
              valeur: t,
              libelle: l.tris[t],
            }))}
            surChoix={(tri) => c.filtrer({ tri })}
          />
          <Puces
            titre=""
            valeur={c.filtres.inactives ? 'inactives' : (c.filtres.palier ?? 'tous')}
            choix={[
              { valeur: 'tous', libelle: l.tous },
              ...props.paliers.map((p) => ({ valeur: p.id, libelle: p.name })),
              { valeur: 'inactives', libelle: l.inactives },
            ]}
            surChoix={(v) =>
              c.filtrer(
                v === 'inactives'
                  ? { inactives: true, palier: null }
                  : { inactives: false, palier: v === 'tous' ? null : v },
              )
            }
          />
        </>
      )}
      {e.etat === 'chargement' ? <EtatChargement texte={l.chargement} /> : null}
      {e.etat === 'erreur' ? (
        <EtatErreur
          texte={e.horsLigne ? l.horsLigne : l.erreur}
          horsLigne={e.horsLigne}
          reessayer={l.reessayer}
          surReessayer={c.lire}
        />
      ) : null}
      {e.etat === 'pret' && e.liste.count === 0 ? (
        <EtatVide titre={l.aucune} aide={l.aucuneAide} />
      ) : null}
      {starting && e.etat === 'pret' && e.liste.count > 0 ? (
        <Text style={styles.bandeau}>{l.demarrage(loyalty.CLIENTES_MIN)}</Text>
      ) : null}
      {e.etat === 'pret'
        ? e.liste.elements.map((x) => (
            <Pressable
              key={x.userId}
              onPress={() => props.surCliente(x.userId)}
              accessibilityRole="button"
              style={styles.ligne}
            >
              {x.photoUrl ? (
                <Image source={{ uri: x.photoUrl }} style={styles.photo} />
              ) : (
                <View style={[styles.photo, styles.sansPhoto]}>
                  <Text style={styles.initiale}>{(x.firstName ?? '?').slice(0, 1)}</Text>
                </View>
              )}
              <View style={styles.textes}>
                <View style={styles.entete}>
                  <Text style={styles.nom} numberOfLines={1}>
                    {x.firstName ?? '—'}
                  </Text>
                  {x.tier ? <Text style={styles.palier}>{x.tier.name}</Text> : null}
                </View>
                <Text style={styles.gris}>{l.ligne(montantAr(x.amountAriary), x.orders)}</Text>
                {x.lastOrderAt ? (
                  <Text style={styles.gris}>{l.derniere(dateCourte(l, x.lastOrderAt))}</Text>
                ) : null}
              </View>
            </Pressable>
          ))
        : null}
      {e.etat === 'pret' && e.liste.curseurSuivant ? (
        <BoutonSecondaire libelle={l.plus} surAppui={c.suite} ton="neutre" />
      ) : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  gris: { fontSize: 14, color: PALETTE.texteSecondaire },
  bandeau: {
    padding: ESPACE.s,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
    color: PALETTE.texte,
    fontSize: 15,
  },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.m,
    minHeight: MIN_TAP_TARGET + 16,
    paddingVertical: ESPACE.s,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.bordure,
  },
  photo: { width: 48, height: 48, borderRadius: 24 },
  sansPhoto: {
    backgroundColor: PALETTE.fondBandeau,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initiale: { fontSize: 18, fontWeight: '700', color: PALETTE.texteSecondaire },
  textes: { flex: 1, gap: 2 },
  entete: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.s },
  nom: { flexShrink: 1, fontSize: 16, fontWeight: '600', color: PALETTE.texte },
  palier: { fontSize: 13, fontWeight: '700', color: PALETTE.action },
});
