/**
 * V2-11 (F7.5) — la fiche d'une cliente : son palier, ses commandes chez
 * moi, ses tailles, ses articles préférés, et ma note privée (jamais vue
 * d'elle). « Offrir une promotion » et « Envoyer un code » arrivent avec
 * F7.24 et F7.9.
 */
import { StyleSheet, Text, View } from 'react-native';

import { PageVerification } from '../../verification/composants/cadre.js';
import { EtatChargement, EtatErreur } from '../../../composants/etats.js';
import { BoutonPrincipal, ChampTexte } from '../../../composants/champs.js';
import { ESPACE, PALETTE } from '../../../composants/theme.js';
import type { UseFicheCliente } from '../hooks/useFicheCliente.js';
import type { LibellesFidelite } from '../libelles.js';
import { Puces } from '../../promotion/index.js';
import { dateCourte, montantAr } from '../vue.js';

export function EcranFicheCliente(props: {
  readonly l: LibellesFidelite;
  readonly f: UseFicheCliente;
  readonly statut: (s: string) => string;
  readonly surRetour: () => void;
}) {
  const { l, f } = props;
  const e = f.etat;
  const titre = e.etat === 'pret' ? (e.fiche.customer.firstName ?? '—') : l.titre;
  return (
    <PageVerification
      titre={titre}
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
          surReessayer={f.lire}
        />
      ) : null}
      {e.etat === 'pret' ? (
        <View style={styles.colonne}>
          <View style={styles.bloc}>
            {e.fiche.customer.tier ? (
              <Text style={styles.palier}>{e.fiche.customer.tier.name}</Text>
            ) : null}
            <Text style={styles.texte}>
              {l.ligne(montantAr(e.fiche.customer.amountAriary), e.fiche.customer.orders)}
            </Text>
            {e.fiche.tierKeptUntil ? (
              <Text style={styles.gris}>{l.garde(dateCourte(l, e.fiche.tierKeptUntil))}</Text>
            ) : null}
            {e.fiche.cancellationsAfterPayment > 0 ? (
              <Text style={styles.gris}>{l.annulations(e.fiche.cancellationsAfterPayment)}</Text>
            ) : null}
            {e.fiche.disputes > 0 ? (
              <Text style={styles.gris}>{l.litiges(e.fiche.disputes)}</Text>
            ) : null}
          </View>

          {e.fiche.sizes.length > 0 ? (
            <View style={styles.bloc}>
              <Text style={styles.titre}>{l.tailles}</Text>
              <Text style={styles.texte}>{e.fiche.sizes.join(' · ')}</Text>
            </View>
          ) : null}
          {e.fiche.favoriteArticles.length > 0 ? (
            <View style={styles.bloc}>
              <Text style={styles.titre}>{l.preferes}</Text>
              {e.fiche.favoriteArticles.map((a) => (
                <Text key={a.id} style={styles.texte}>
                  {a.name} × {a.quantity}
                </Text>
              ))}
            </View>
          ) : null}
          <View style={styles.bloc}>
            <Text style={styles.titre}>{l.commandes}</Text>
            {e.fiche.orders.map((o) => (
              <View key={o.id} style={styles.ligne}>
                <Text style={styles.texte}>
                  #{o.number} · {dateCourte(l, o.createdAt)}
                </Text>
                <Text style={styles.gris}>
                  {props.statut(o.status)} · {montantAr(o.totalAriary)} Ar
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.bloc}>
            <ChampTexte
              label={l.note}
              valeur={f.note}
              exemple={l.noteAide}
              enErreur={false}
              surSaisie={f.changerNote}
              maxLength={1000}
            />
            <Text style={styles.gris}>{l.noteAide}</Text>
            <BoutonPrincipal
              libelle={l.enregistrer}
              libelleAttente={l.envoi}
              enCours={f.envoi}
              actif={!f.envoi}
              surAppui={() => void f.enregistrer()}
            />
            {f.enregistree ? <Text style={styles.vif}>{l.enregistree}</Text> : null}
          </View>
          {/* V2-12 (F7.9) — un geste : un code à usage unique, posé tout seul. */}
          <View style={styles.bloc}>
            <Text style={styles.titre}>{l.envoyerCode}</Text>
            <ChampTexte
              label={l.montantCode}
              valeur={f.code.montant}
              exemple="5 000"
              enErreur={!f.code.valide}
              surSaisie={f.code.changerMontant}
              keyboardType="number-pad"
            />
            {f.code.valide ? null : <Text style={styles.gris}>{l.montantInvalide}</Text>}
            <Puces
              titre={l.validite}
              valeur={f.code.jours}
              choix={([7, 30, 90] as const).map((j) => ({ valeur: j, libelle: l.jours(j) }))}
              surChoix={f.code.changerJours}
            />
            <BoutonPrincipal
              libelle={l.envoyerCode}
              libelleAttente={l.envoi}
              enCours={f.code.envoi}
              actif={f.code.valide && !f.code.envoi}
              surAppui={() => void f.code.envoyer()}
            />
            {f.code.envoye ? <Text style={styles.vif}>{l.codeEnvoye(f.code.envoye)}</Text> : null}
          </View>
          {e.fiche.codes.length > 0 ? (
            <View style={styles.bloc}>
              <Text style={styles.titre}>{l.codes}</Text>
              {e.fiche.codes.map((c) => (
                <View key={c.code} style={styles.ligne}>
                  <Text style={styles.texte}>
                    {c.code} · {montantAr(c.amountAriary)} Ar
                  </Text>
                  <Text style={styles.gris}>
                    {l.statutsCode[c.status]} · {l.jusquau(dateCourte(l, c.expiresAt))}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: ESPACE.l },
  bloc: { gap: ESPACE.xs },
  titre: { fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  texte: { fontSize: 15, color: PALETTE.texte },
  gris: { fontSize: 14, color: PALETTE.texteSecondaire },
  vif: { fontSize: 14, fontWeight: '600', color: PALETTE.succes },
  palier: { fontSize: 18, fontWeight: '700', color: PALETTE.action },
  ligne: {
    paddingVertical: ESPACE.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.bordure,
  },
});
