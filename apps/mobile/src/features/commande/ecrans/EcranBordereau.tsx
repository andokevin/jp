/**
 * F5.1 — le bordereau de préparation, **fait pour l'écran** : beaucoup de
 * boutiques n'ont pas d'imprimante. Le numéro en très grand, le destinataire,
 * l'adresse par quartier et repères, les pièces — tout est sélectionnable, rien
 * de superflu. Aucun bouton « Partager » : l'adresse complète ne quitte pas
 * le bordereau (R-L8, RB8).
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { order } from '@jp/contracts';

import { MessageErreur } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import { adresseBordereau, ligneBordereau, telephoneBordereau } from '../bordereau-vue.js';
import { dateHeure } from '../frise-vue.js';
import type { UseBordereau } from '../hooks/useCommande.js';
import type { LibellesCommande } from '../libelles.js';

export function EcranBordereau(props: {
  readonly l: LibellesCommande;
  readonly bordereau: UseBordereau;
  readonly surRetour: () => void;
}) {
  const { l } = props;
  const e = props.bordereau.etat;
  return (
    <PageVerification
      titre={l.bordereau}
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
            onPress={props.bordereau.reessayer}
            accessibilityRole="button"
            style={styles.cible}
          >
            <Text style={styles.lien}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : (
        <Bordereau l={l} b={e.donnee} />
      )}
    </PageVerification>
  );
}

function Bordereau({ l, b }: { readonly l: LibellesCommande; readonly b: order.PackingSlip }) {
  const adresse = adresseBordereau(b);
  return (
    <View style={styles.colonne}>
      <View style={styles.entete}>
        <Text
          style={styles.numero}
          selectable
          accessibilityLabel={l.numeroLibelle.replace('{numero}', b.number)}
        >
          {order.formatNumero(b.number)}
        </Text>
        <Text style={styles.petit}>{l.recopier}</Text>
      </View>

      <Bloc titre={l.pour}>
        <Text style={styles.grand} selectable>
          {b.recipient.firstName ?? '—'}
        </Text>
        <Text style={styles.texte} selectable>
          {l.telephone} : {telephoneBordereau(b, l)}
        </Text>
      </Bloc>

      <Bloc titre={l.adresse}>
        {adresse.length > 0 ? (
          adresse.map((ligne, k) => (
            <Text key={k} style={k === 0 ? styles.grand : styles.texte} selectable>
              {ligne}
            </Text>
          ))
        ) : (
          <Text style={styles.texte}>{l.sansAdresse}</Text>
        )}
      </Bloc>

      {b.handover ? (
        <Bloc titre={l.remiseConvenuBordereau}>
          <Text style={styles.grand} selectable>
            {b.handover.location}
          </Text>
          <Text style={styles.texte}>{dateHeure(b.handover.time, l)}</Text>
        </Bloc>
      ) : null}

      <Bloc titre={l.pieces.replace('{n}', String(b.pieces))}>
        {b.lines.map((x, k) => (
          <Text key={k} style={styles.texte} selectable>
            {ligneBordereau(x)}
          </Text>
        ))}
      </Bloc>

      {b.buyerNote ? (
        <Bloc titre={l.noteAcheteuse}>
          <Text style={styles.texte} selectable>
            {b.buyerNote}
          </Text>
        </Bloc>
      ) : null}

      {b.shippingMethod ? (
        <Text style={styles.petit}>
          {l.moyenDeclare} : {l.moyens[b.shippingMethod]}
        </Text>
      ) : null}
    </View>
  );
}

function Bloc(props: { readonly titre: string; readonly children: React.ReactNode }) {
  return (
    <View style={styles.carte}>
      <Text style={styles.titreBloc} accessibilityRole="header">
        {props.titre}
      </Text>
      {props.children}
    </View>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: 12 },
  entete: { alignItems: 'center', gap: 4, paddingVertical: 8 },
  numero: { fontSize: 64, fontWeight: '800', letterSpacing: 2, color: PALETTE.texte },
  carte: {
    gap: 6,
    padding: 16,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  titreBloc: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: PALETTE.texteSecondaire,
  },
  grand: { fontSize: 22, fontWeight: '700', color: PALETTE.texte },
  texte: { fontSize: 17, lineHeight: 24, color: PALETTE.texte },
  petit: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire, textAlign: 'center' },
  fantome: { height: 320, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  cible: { minHeight: 48, justifyContent: 'center' },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
});
