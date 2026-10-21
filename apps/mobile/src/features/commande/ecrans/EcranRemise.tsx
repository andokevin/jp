/**
 * F5.11 — le fil de remise : la carte du point (lieu, moment, accord), le
 * formulaire de proposition en pastilles (pas de sélecteur de date à
 * installer), puis les messages. **Le lieu s'écrit à la main** : aucune
 * autocomplétion d'adresse (R-L2). Même écran pour l'acheteuse et la boutique.
 */
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { order } from '@jp/contracts';

import { BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import { dateHeure } from '../frise-vue.js';
import type { UseRemise } from '../hooks/useRemise.js';
import type { LibellesCommande } from '../libelles.js';
import {
  erreurRemise,
  etatPoint,
  heuresDisponibles,
  joursProposes,
  phrasePoint,
  saisiePoint,
} from '../remise-vue.js';

export function EcranRemise(props: {
  readonly l: LibellesCommande;
  readonly remise: UseRemise;
  readonly pourBoutique: boolean;
  readonly surRetour: () => void;
}) {
  const { l, remise: r } = props;
  const e = r.etat;
  const titre =
    e.etat === 'pret' ? `${l.remise} · ${order.formatNumero(e.donnee.number)}` : l.remise;
  return (
    <PageVerification
      titre={titre}
      horsLigne={e.etat === 'horsLigne'}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {e.etat === 'chargement' ? (
        <View style={styles.fantome} accessibilityState={{ busy: true }} />
      ) : e.etat === 'erreur' || e.etat === 'horsLigne' ? (
        <View>
          {e.etat === 'erreur' ? <MessageErreur texte={l.erreur} /> : null}
          <Pressable onPress={r.reessayer} accessibilityRole="button" style={styles.cible}>
            <Text style={styles.lien}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : (
        <Fil l={l} r={r} f={e.donnee} pourBoutique={props.pourBoutique} />
      )}
    </PageVerification>
  );
}

function Fil(props: {
  readonly l: LibellesCommande;
  readonly r: UseRemise;
  readonly f: order.HandoverThread;
  readonly pourBoutique: boolean;
}) {
  const { l, r, f } = props;
  const etat = etatPoint(f);
  const date = (iso: string) => dateHeure(iso, l);
  const proposable = f.open && etat !== 'convenu';
  return (
    <View style={styles.colonne}>
      <View style={[styles.carte, etat === 'convenu' && styles.carteConvenue]}>
        <Text style={styles.titreBloc} accessibilityRole="header">
          {l.remise}
        </Text>
        {f.point ? (
          <>
            <Text style={styles.grand} selectable>
              {f.point.location}
            </Text>
            <Text style={styles.texte}>{date(f.point.time)}</Text>
          </>
        ) : null}
        <Text style={styles.petitGauche} accessibilityLiveRegion="polite">
          {phrasePoint(f, l, props.pourBoutique, date)}
        </Text>
        {f.open && etat === 'aAccepter' ? (
          <BoutonPrincipal
            libelle={l.remiseAccord}
            libelleAttente={l.envoi}
            enCours={r.enCours}
            actif={!r.enCours}
            surAppui={() => void r.accepter(f.point!.proposedAt)}
          />
        ) : null}
        {proposable && !r.formulaire ? (
          <Pressable onPress={r.ouvrirFormulaire} accessibilityRole="button" style={styles.cible}>
            <Text style={styles.lien}>{etat === 'aucun' ? l.remiseProposer : l.remiseAutre}</Text>
          </Pressable>
        ) : null}
      </View>

      {proposable && r.formulaire ? <Formulaire l={l} r={r} /> : null}
      {r.erreur ? <MessageErreur texte={erreurRemise(r.erreur, l)} /> : null}

      <View style={styles.colonne}>
        {f.messages.length === 0 ? (
          <Text style={styles.petit}>{l.remiseVide}</Text>
        ) : (
          f.messages.map((m) => (
            <View key={m.id} style={[styles.bulle, m.mine ? styles.bulleMoi : styles.bulleAutre]}>
              <Text style={styles.texte} selectable>
                {m.text}
              </Text>
              <Text style={styles.heure}>{date(m.at)}</Text>
            </View>
          ))
        )}
        <Pressable onPress={r.relire} accessibilityRole="button" style={styles.cible}>
          <Text style={[styles.lien, styles.centre]}>{l.remiseActualiser}</Text>
        </Pressable>
      </View>

      {f.open ? (
        <View style={styles.saisie}>
          <TextInput
            style={styles.champMessage}
            value={r.brouillon}
            onChangeText={r.saisirBrouillon}
            placeholder={l.remiseMessage}
            placeholderTextColor={PALETTE.texteSecondaire}
            accessibilityLabel={l.remiseMessage}
            maxLength={order.HANDOVER_MESSAGE_MAX}
            multiline
          />
          <Pressable
            onPress={() => void r.ecrire()}
            disabled={r.enCours || r.brouillon.trim() === ''}
            accessibilityRole="button"
            style={[styles.envoyer, (r.enCours || r.brouillon.trim() === '') && styles.eteint]}
          >
            <Text style={styles.envoyerTexte}>{l.remiseEnvoyer}</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.petit}>{l.remiseFerme}</Text>
      )}
    </View>
  );
}

function Formulaire({ l, r }: { readonly l: LibellesCommande; readonly r: UseRemise }) {
  const maintenant = new Date();
  const heures = r.jour === null ? [] : heuresDisponibles(maintenant, r.jour);
  const pret = saisiePoint(r.lieu, r.jour, r.heure, maintenant) !== null;
  return (
    <View style={[styles.carte, styles.colonne]}>
      <ChampTexte
        label={l.remiseLieu}
        valeur={r.lieu}
        exemple={l.remiseLieuAide}
        enErreur={false}
        surSaisie={r.saisirLieu}
        autoComplete="off"
        maxLength={order.HANDOVER_LOCATION_MAX}
        returnKeyType="next"
      />
      <Text style={styles.petitGauche}>{l.remiseJour}</Text>
      <Puces
        options={joursProposes(maintenant, l).map((j) => ({ cle: j.decalage, libelle: j.libelle }))}
        choisi={r.jour}
        surChoix={r.choisirJour}
      />
      {r.jour !== null ? (
        <>
          <Text style={styles.petitGauche}>{l.remiseHeure}</Text>
          <Puces
            options={heures.map((h) => ({ cle: h, libelle: `${h} h` }))}
            choisi={r.heure}
            surChoix={r.choisirHeure}
          />
        </>
      ) : null}
      <BoutonPrincipal
        libelle={l.remiseProposer}
        libelleAttente={l.envoi}
        enCours={r.enCours}
        actif={pret && !r.enCours}
        surAppui={() => void r.proposer()}
      />
    </View>
  );
}

function Puces(props: {
  readonly options: readonly { readonly cle: number; readonly libelle: string }[];
  readonly choisi: number | null;
  readonly surChoix: (cle: number) => void;
}) {
  return (
    <View style={styles.puces} accessibilityRole="radiogroup">
      {props.options.map((o) => {
        const choisi = props.choisi === o.cle;
        return (
          <Pressable
            key={o.cle}
            onPress={() => props.surChoix(o.cle)}
            accessibilityRole="radio"
            accessibilityState={{ checked: choisi }}
            style={[styles.puce, choisi && styles.puceAction]}
          >
            <Text style={[styles.puceTexte, choisi && styles.puceTexteAction]}>{o.libelle}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: 12 },
  carte: {
    gap: 8,
    padding: 16,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  carteConvenue: { backgroundColor: PALETTE.fondSucces, borderColor: PALETTE.succes },
  titreBloc: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: PALETTE.texteSecondaire,
  },
  grand: { fontSize: 20, fontWeight: '700', color: PALETTE.texte },
  texte: { fontSize: 15, lineHeight: 21, color: PALETTE.texte },
  heure: { fontSize: 12, color: PALETTE.texteSecondaire },
  petit: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire, textAlign: 'center' },
  petitGauche: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
  bulle: { maxWidth: '85%', gap: 2, padding: 12, borderRadius: RAYONS.carte },
  bulleMoi: { alignSelf: 'flex-end', backgroundColor: PALETTE.fondIdentite },
  bulleAutre: { alignSelf: 'flex-start', backgroundColor: PALETTE.fondBandeau },
  saisie: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  champMessage: {
    flex: 1,
    minHeight: 48,
    maxHeight: 120,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: RAYONS.champ,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    fontSize: 15,
    color: PALETTE.texte,
  },
  envoyer: {
    minHeight: 48,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    backgroundColor: PALETTE.action,
  },
  envoyerTexte: { fontSize: 15, fontWeight: '700', color: PALETTE.texteInverse },
  eteint: { opacity: 0.5 },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  puce: {
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  puceAction: { borderColor: PALETTE.action },
  puceTexte: { fontSize: 14, color: PALETTE.texte },
  puceTexteAction: { fontWeight: '700', color: PALETTE.action },
  fantome: { height: 320, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  cible: { minHeight: 48, justifyContent: 'center' },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
  centre: { textAlign: 'center' },
});
