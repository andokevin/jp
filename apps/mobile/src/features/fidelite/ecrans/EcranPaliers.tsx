/** V2-11 (F7.6) — « Mes paliers » : activer, renommer, régler les seuils, ajouter ou retirer. */
import { StyleSheet, Switch, Text, View } from 'react-native';
import { MIN_TAP_TARGET } from '@jp/ui';
import { loyalty } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonSecondaire, EtatChargement, EtatErreur } from '../../../composants/etats.js';
import { BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { UsePaliers } from '../hooks/usePaliers.js';
import type { LibellesFidelite } from '../libelles.js';

export function EcranPaliers(props: {
  readonly l: LibellesFidelite;
  readonly p: UsePaliers;
  readonly surRetour: () => void;
}) {
  const { l, p } = props;
  return (
    <PageVerification
      titre={l.paliers}
      horsLigne={p.charge === 'erreur' && p.horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {p.charge === 'chargement' ? <EtatChargement texte={l.chargement} /> : null}
      {p.charge === 'erreur' ? (
        <EtatErreur
          texte={p.horsLigne ? l.horsLigne : l.erreur}
          horsLigne={p.horsLigne}
          reessayer={l.reessayer}
          surReessayer={p.lire}
        />
      ) : null}
      {p.charge === 'pret' ? (
        <View style={styles.colonne}>
          <View style={styles.interrupteur}>
            <Text style={[styles.titre, styles.flexible]}>{l.activer}</Text>
            <Switch value={p.actifs} onValueChange={p.basculer} accessibilityLabel={l.activer} />
          </View>
          {p.actifs ? null : <Text style={styles.gris}>{l.desactiveAide}</Text>}
          <Text style={styles.gris}>{l.phrase}</Text>
          <Text style={styles.gris}>{l.seuilAide}</Text>
          {p.paliers.map((t, i) => (
            <View key={i} style={styles.carte}>
              <ChampTexte
                label={`${i + 1}. ${l.nomPalier}`}
                valeur={t.name}
                exemple={loyalty.NOMS_PALIERS_DEFAUT.fr[i] ?? ''}
                enErreur={t.name.trim().length === 0}
                surSaisie={(name) => p.changer(i, { name })}
                maxLength={loyalty.NOM_PALIER_MAX}
              />
              <ChampTexte
                label={l.seuilCommandes}
                valeur={t.commandes}
                exemple="3"
                enErreur={false}
                surSaisie={(commandes) => p.changer(i, { commandes })}
                keyboardType="number-pad"
              />
              <ChampTexte
                label={l.seuilMontant}
                valeur={t.montant}
                exemple="100 000"
                enErreur={false}
                surSaisie={(montant) => p.changer(i, { montant })}
                keyboardType="number-pad"
              />
              {p.paliers.length > loyalty.PALIERS_MIN ? (
                <BoutonSecondaire libelle={l.retirer} ton="danger" surAppui={() => p.retirer(i)} />
              ) : null}
            </View>
          ))}
          {p.paliers.length < loyalty.PALIERS_MAX ? (
            <BoutonSecondaire libelle={l.ajouter} surAppui={p.ajouter} />
          ) : null}
          {p.probleme ? <MessageErreur texte={p.probleme} /> : null}
          {p.refus ? <MessageErreur texte={p.refus} /> : null}
          <BoutonPrincipal
            libelle={l.enregistrerPaliers}
            libelleAttente={l.envoi}
            enCours={p.envoi}
            actif={p.probleme === null && !p.envoi}
            surAppui={() => void p.enregistrer()}
          />
          {p.enregistre ? <Text style={styles.vif}>{l.enregistres}</Text> : null}
        </View>
      ) : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: ESPACE.m },
  titre: { fontSize: 16, fontWeight: '700', color: PALETTE.texte },
  gris: { fontSize: 14, color: PALETTE.texteSecondaire },
  vif: { fontSize: 15, fontWeight: '700', color: PALETTE.succes },
  flexible: { flex: 1 },
  interrupteur: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.m,
    minHeight: MIN_TAP_TARGET,
  },
  carte: {
    gap: ESPACE.s,
    padding: ESPACE.m,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
});
