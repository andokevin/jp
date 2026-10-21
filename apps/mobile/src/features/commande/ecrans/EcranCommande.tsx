/**
 * F3.7 — « Ma commande » (spec §6) : le numéro en très grand, à dire au
 * téléphone ou au relais ; le statut ; la phrase honnête sur la boutique
 * (R-E1, RB12) ; les lignes et les montants figés.
 *
 * F4.1 — le bloc « paiement » sous le total : le bouton (payer, reprendre,
 * payer à nouveau), la phrase de l'étape, le refus du serveur.
 */
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { order } from '@jp/contracts';

import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import { montant, texteFrais, texteLigne } from '../commande-vue.js';
import type { UseCommande } from '../hooks/useCommande.js';
import type { LibellesCommande } from '../libelles.js';

/** F4.1 — ce que la route a calculé pour le bloc de paiement. */
export interface BlocPaiement {
  readonly bouton: string | null;
  readonly phrase: string;
  readonly enCours: boolean;
  readonly erreur: string | null;
  readonly surPayer: () => void;
}

export function EcranCommande(props: {
  readonly l: LibellesCommande;
  readonly commande: UseCommande;
  readonly surRetour: () => void;
  readonly paiement?: BlocPaiement | null;
}) {
  const { l } = props;
  const e = props.commande.etat;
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
          <Pressable
            onPress={props.commande.reessayer}
            accessibilityRole="button"
            style={styles.cible}
          >
            <Text style={styles.lien}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : (
        <Detail l={l} c={e.donnee} paiement={props.paiement ?? null} />
      )}
    </PageVerification>
  );
}

function Detail({
  l,
  c,
  paiement,
}: {
  readonly l: LibellesCommande;
  readonly c: order.Order;
  readonly paiement: BlocPaiement | null;
}) {
  const numero = order.formatNumero(c.number);
  return (
    <View style={styles.colonne}>
      <View style={styles.entete}>
        <Text style={styles.petit}>{l.numero}</Text>
        <Text
          style={styles.numero}
          selectable
          accessibilityLabel={l.numeroLibelle.replace('{numero}', c.number)}
        >
          {numero}
        </Text>
        <Text style={styles.statut}>{l.statuts[c.status]}</Text>
        <Text style={styles.petit}>{l.appuiLong}</Text>
      </View>
      <View style={styles.carte}>
        <Text style={styles.fort}>{c.shop.nom}</Text>
        {c.shop.verifiee ? <Text style={styles.petit}>✓ {l.verifiee}</Text> : null}
        {c.lines.map((x) => (
          <View key={x.id} style={styles.ligne}>
            {x.thumbUrl ? (
              <Image source={{ uri: x.thumbUrl }} style={styles.vignette} />
            ) : (
              <View style={[styles.vignette, styles.sansImage]} />
            )}
            <Text style={[styles.texte, styles.flexible]}>{texteLigne(x)}</Text>
            <Text style={styles.texte}>{montant(x.lineTotalAriary)}</Text>
          </View>
        ))}
      </View>
      <View style={styles.colonne}>
        <Rangee texte={l.sousTotal} valeur={montant(c.subtotalAriary)} />
        <Rangee texte={l.livraison} valeur={texteFrais(c.shippingFeeAriary, l)} />
        <View style={styles.rangee}>
          <Text style={styles.total}>{l.total}</Text>
          <Text style={styles.total}>{montant(c.totalAriary)}</Text>
        </View>
      </View>
      {paiement ? (
        <View style={styles.colonne} accessibilityLiveRegion="polite">
          {paiement.bouton ? (
            <BoutonPrincipal
              libelle={paiement.bouton}
              libelleAttente={l.envoi}
              enCours={paiement.enCours}
              actif={!paiement.enCours}
              surAppui={paiement.surPayer}
            />
          ) : null}
          <Text style={styles.petit}>{paiement.phrase}</Text>
          {paiement.erreur ? <MessageErreur texte={paiement.erreur} /> : null}
        </View>
      ) : c.status === 'awaiting_payment' ? (
        <Text style={styles.petit}>{l.paiementBientot}</Text>
      ) : null}
    </View>
  );
}

function Rangee(props: { readonly texte: string; readonly valeur: string }) {
  return (
    <View style={styles.rangee}>
      <Text style={styles.texte}>{props.texte}</Text>
      <Text style={styles.texte}>{props.valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: 12 },
  entete: { alignItems: 'center', gap: 6, paddingVertical: 12 },
  numero: { fontSize: 44, fontWeight: '800', letterSpacing: 1, color: PALETTE.texte },
  statut: { fontSize: 16, fontWeight: '600', color: PALETTE.identite },
  carte: {
    gap: 10,
    padding: 16,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  vignette: { width: 48, height: 48, borderRadius: RAYONS.carte },
  sansImage: { backgroundColor: PALETTE.fondBandeau },
  flexible: { flex: 1 },
  rangee: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  texte: { fontSize: 15, color: PALETTE.texte },
  fort: { fontSize: 16, fontWeight: '700', color: PALETTE.texte },
  total: { fontSize: 20, fontWeight: '700', color: PALETTE.texte },
  petit: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire, textAlign: 'center' },
  fantome: { height: 260, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  cible: { minHeight: 48, justifyContent: 'center' },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
});
