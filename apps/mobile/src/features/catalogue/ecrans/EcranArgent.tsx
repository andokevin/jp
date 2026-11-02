/**
 * Lot MVP 6 — « Mon argent » : ce que JP doit à la boutique (DP-07 amendé,
 * compte unique). Trois montants — à verser, en attente, déjà versé — puis
 * les mouvements.
 *
 * Lot R — sous « À vous verser », le bouton **Retirer** (ou la raison pour
 * laquelle il n'est pas là), le retrait en cours, puis « Mes retraits ». La
 * boutique ne fait que demander : le versement s'inscrit côté JP.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { payment } from '@jp/contracts';
import { Offline } from '@jp/identite';

import { MessageErreur } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import { blocageRetrait, libelleMouvement, montantArgent, statutRetrait } from '../argent-vue.js';
import { FeuilleRetrait } from '../composants/FeuilleRetrait.js';
import type { Charge } from '../hooks/useCatalogue.js';
import type { LibellesArticle } from '../libelles.js';

export function EcranArgent(props: {
  readonly l: LibellesArticle;
  readonly argent: { readonly etat: Charge<payment.ShopMoney>; readonly recharger: () => void };
  /** Lot R — les retraits et leurs règles ; en erreur, la section ne s'affiche pas. */
  readonly retraits: {
    readonly etat: Charge<payment.WithdrawalList>;
    readonly recharger: () => void;
  };
  /** Rend le message d'erreur à afficher, ou `null` si la demande est partie. */
  readonly surDemanderRetrait: (montant: number) => Promise<string | null>;
  readonly date: (iso: string) => string;
  readonly surRetour: () => void;
}) {
  const { l } = props;
  const e = props.argent.etat;
  const r = props.retraits.etat;
  const [feuille, setFeuille] = useState(false);
  const [demande, setDemande] = useState(false);
  return (
    <PageVerification
      titre={l.argent}
      horsLigne={e.etat === 'erreur' && e.erreur instanceof Offline}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {e.etat === 'chargement' ? (
        <View style={styles.fantome} accessibilityState={{ busy: true }} />
      ) : e.etat === 'erreur' ? (
        <View>
          <MessageErreur texte={e.erreur instanceof Offline ? l.horsLigne : l.erreurInconnue} />
          <Pressable
            onPress={props.argent.recharger}
            accessibilityRole="button"
            style={styles.cible}
          >
            <Text style={styles.lien}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.colonne}>
          <View style={[styles.carte, styles.carteForte]}>
            <Text style={styles.petit}>{l.argentDisponible}</Text>
            <Text style={styles.grand} selectable>
              {montantArgent(e.donnee.availableAriary)}
            </Text>
            <Text style={styles.petit}>{l.argentDisponibleAide}</Text>
          </View>
          {r.etat === 'pret' ? (
            <Retrait
              l={l}
              disponible={e.donnee.availableAriary}
              liste={r.donnee}
              demande={demande}
              surRetirer={() => {
                setDemande(false);
                setFeuille(true);
              }}
            />
          ) : null}
          <View style={styles.rangee}>
            <View style={[styles.carte, styles.flexible]}>
              <Text style={styles.petit}>{l.argentAttente}</Text>
              <Text style={styles.moyen}>{montantArgent(e.donnee.pendingAriary)}</Text>
              <Text style={styles.petit}>{l.argentAttenteAide}</Text>
            </View>
            <View style={[styles.carte, styles.flexible]}>
              <Text style={styles.petit}>{l.argentVerse}</Text>
              <Text style={styles.moyen}>{montantArgent(e.donnee.paidOutAriary)}</Text>
            </View>
          </View>
          <Text style={styles.petit}>{l.argentInfo}</Text>

          {r.etat === 'pret' && r.donnee.items.length > 0 ? (
            <>
              <Text style={styles.titre} accessibilityRole="header">
                {l.retraits}
              </Text>
              {r.donnee.items.map((w) => (
                <View key={w.id} style={styles.ligne}>
                  <View style={styles.flexible}>
                    <Text style={styles.texte}>{statutRetrait(w, l)}</Text>
                    <Text style={styles.petit}>
                      {props.date(w.closedAt ?? w.requestedAt)} · {w.destination}
                    </Text>
                  </View>
                  <Text style={[styles.texte, w.status === 'refused' && styles.negatif]}>
                    {montantArgent(w.amountAriary)}
                  </Text>
                </View>
              ))}
            </>
          ) : null}

          <Text style={styles.titre} accessibilityRole="header">
            {l.argentMouvements}
          </Text>
          {e.donnee.movements.length === 0 ? (
            <Text style={styles.petit}>{l.argentAucun}</Text>
          ) : (
            e.donnee.movements.map((m) => (
              <View key={m.id} style={styles.ligne}>
                <View style={styles.flexible}>
                  <Text style={styles.texte}>{libelleMouvement(m, l)}</Text>
                  <Text style={styles.petit}>{props.date(m.at)}</Text>
                </View>
                <Text style={[styles.texte, m.amountAriary < 0 && styles.negatif]}>
                  {montantArgent(m.amountAriary, true)}
                </Text>
              </View>
            ))
          )}
        </View>
      )}
      {/* Montée à l'ouverture seulement : le montant prérempli est le disponible du moment. */}
      {feuille && e.etat === 'pret' && r.etat === 'pret' ? (
        <FeuilleRetrait
          l={l}
          visible
          disponible={e.donnee.availableAriary}
          regles={r.donnee.rules}
          surFermeture={() => setFeuille(false)}
          surDemander={async (montant) => {
            const message = await props.surDemanderRetrait(montant);
            if (message === null) {
              setFeuille(false);
              setDemande(true);
            }
            return message;
          }}
        />
      ) : null}
    </PageVerification>
  );
}

/** Le bouton « Retirer », ou ce qui l'empêche, ou le retrait en cours. */
function Retrait(props: {
  readonly l: LibellesArticle;
  readonly disponible: number;
  readonly liste: payment.WithdrawalList;
  readonly demande: boolean;
  readonly surRetirer: () => void;
}) {
  const { l, liste } = props;
  const blocage = blocageRetrait(props.disponible, liste);
  if (blocage === 'enCours' && liste.pending) {
    return (
      <View style={[styles.carte, styles.carteAttente]} accessibilityLiveRegion="polite">
        <Text style={styles.texte}>
          {l.retraitEnCours
            .replace('{montant}', montantArgent(liste.pending.amountAriary))
            .replace('{heures}', String(liste.rules.delayHours))}
        </Text>
        {props.demande ? <Text style={styles.petit}>{l.retraitDemande}</Text> : null}
      </View>
    );
  }
  if (blocage === 'nonVerifiee') return <Text style={styles.petit}>{l.retraitImpossible}</Text>;
  return (
    <View style={styles.colonne}>
      <Pressable
        onPress={props.surRetirer}
        disabled={blocage !== null}
        accessibilityRole="button"
        accessibilityState={{ disabled: blocage !== null }}
        style={[styles.bouton, blocage !== null && styles.boutonEteint]}
      >
        <Text style={[styles.boutonTexte, blocage !== null && styles.boutonTexteEteint]}>
          {l.retirerArgent}
        </Text>
      </Pressable>
      {blocage === 'sousMinimum' ? (
        <Text style={styles.petit}>
          {l.retraitMinimum.replace('{montant}', montantArgent(liste.rules.minimumAriary))}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: 12 },
  rangee: { flexDirection: 'row', gap: 12 },
  flexible: { flex: 1 },
  carte: {
    gap: 4,
    padding: 14,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  carteForte: { backgroundColor: PALETTE.fondSucces, borderColor: PALETTE.succes },
  carteAttente: { backgroundColor: PALETTE.fondBandeau },
  bouton: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.action,
  },
  boutonEteint: { backgroundColor: PALETTE.fondBandeau },
  boutonTexte: { fontSize: 16, fontWeight: '700', color: PALETTE.texteInverse },
  boutonTexteEteint: { color: PALETTE.texteSecondaire },
  grand: { fontSize: 30, fontWeight: '800', color: PALETTE.texte },
  moyen: { fontSize: 18, fontWeight: '700', color: PALETTE.texte },
  titre: { fontSize: 16, fontWeight: '700', color: PALETTE.texte, marginTop: 8 },
  texte: { fontSize: 15, color: PALETTE.texte },
  negatif: { color: PALETTE.texteSecondaire },
  petit: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.bordure,
  },
  fantome: { height: 240, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  cible: { minHeight: 48, justifyContent: 'center' },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
});
