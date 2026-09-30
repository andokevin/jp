/**
 * F3.3 — « Mes adresses » (design §1, §2). Un seul écran, deux vues : le
 * carnet, et le formulaire d'ajout ou de modification. Enregistré : retour
 * au carnet, relu depuis le serveur.
 */
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { address } from '@jp/contracts';
import { ApiRequestFailed, Offline } from '@jp/identite';
import { SPACING, TYPOGRAPHY } from '@jp/ui';

import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import {
  corpsCreation,
  corpsModification,
  fautesDe,
  formulaireDe,
  ligneCompte,
  nomAffiche,
  peutAjouter,
  type Formulaire,
} from '../adresses-vue.js';
import { CarteAdresse, CarteFantome } from '../composants/CarteAdresse.js';
import { FormulaireAdresse } from '../composants/FormulaireAdresse.js';
import type { UseCarnet } from '../hooks/useCarnet.js';
import type { LibellesAdresses } from '../libelles.js';

type Vue =
  | { readonly quoi: 'carnet' }
  | { readonly quoi: 'formulaire'; readonly adresse: address.Address | null };

function messageDe(e: unknown, l: LibellesAdresses): string {
  if (e instanceof Offline) return l.horsLigne;
  if (e instanceof ApiRequestFailed && e.body?.message) return e.body.message;
  return l.erreur;
}

export function EcranCarnet(props: {
  readonly l: LibellesAdresses;
  readonly carnet: UseCarnet;
  readonly surRetour: () => void;
}) {
  const [vue, setVue] = useState<Vue>({ quoi: 'carnet' });
  if (vue.quoi === 'formulaire') {
    return (
      <VueFormulaire
        key={vue.adresse?.id ?? 'nouvelle'}
        l={props.l}
        carnet={props.carnet}
        adresse={vue.adresse}
        surFin={() => setVue({ quoi: 'carnet' })}
      />
    );
  }
  return (
    <VueCarnet
      l={props.l}
      carnet={props.carnet}
      surRetour={props.surRetour}
      surOuvrir={(adresse) => setVue({ quoi: 'formulaire', adresse })}
    />
  );
}

function VueCarnet(props: {
  readonly l: LibellesAdresses;
  readonly carnet: UseCarnet;
  readonly surRetour: () => void;
  readonly surOuvrir: (a: address.Address | null) => void;
}) {
  const { l } = props;
  const e = props.carnet.etat;
  return (
    <PageVerification
      titre={l.titre}
      horsLigne={e.etat === 'horsLigne'}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {e.etat === 'chargement' ? (
        <View accessibilityLabel={l.titre} accessibilityState={{ busy: true }}>
          <CarteFantome />
          <CarteFantome />
          <CarteFantome />
        </View>
      ) : e.etat === 'erreur' || e.etat === 'horsLigne' ? (
        <View style={styles.bloc}>
          {e.etat === 'erreur' ? <MessageErreur texte={l.erreur} /> : null}
          <Pressable
            onPress={props.carnet.reessayer}
            accessibilityRole="button"
            style={styles.secondaire}
          >
            <Text style={styles.secondaireTexte}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : (
        <>
          {e.carnet.items.length === 0 ? <Text style={styles.vide}>{l.vide}</Text> : null}
          {e.carnet.items.map((a) => (
            <CarteAdresse key={a.id} adresse={a} l={l} surModifier={() => props.surOuvrir(a)} />
          ))}
          {peutAjouter(e.carnet.items.length, e.carnet.max) ? (
            <View style={styles.bloc}>
              <BoutonPrincipal
                libelle={`+ ${l.ajouter}`}
                libelleAttente={l.ajouter}
                enCours={false}
                actif
                surAppui={() => props.surOuvrir(null)}
              />
            </View>
          ) : null}
          {e.carnet.items.length > 0 ? (
            <Text style={styles.compte} accessibilityLiveRegion="polite">
              {ligneCompte(e.carnet.items.length, e.carnet.max, l)}
            </Text>
          ) : null}
        </>
      )}
    </PageVerification>
  );
}

function VueFormulaire(props: {
  readonly l: LibellesAdresses;
  readonly carnet: UseCarnet;
  readonly adresse: address.Address | null;
  readonly surFin: () => void;
}) {
  const { l, adresse } = props;
  const [f, setF] = useState<Formulaire>(() => formulaireDe(adresse));
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [confirmer, setConfirmer] = useState(false);
  // Revue — la garde du double appui est une ref, lue à l'instant de
  // l'appui : `enCours` n'est pas encore à jour au second appui, et son
  // `finally` rallumerait le bouton pendant que le premier envoi vole.
  const occupe = useRef(false);
  const patch = adresse ? corpsModification(adresse, f) : null;
  const valide = fautesDe(f).length === 0 && (adresse === null || patch !== null);

  const agir = async (travail: () => Promise<unknown>) => {
    if (occupe.current) return;
    occupe.current = true;
    setEnCours(true);
    setErreur(null);
    try {
      // `null` : un envoi déjà en vol (double appui) — on attend le premier.
      if ((await travail()) !== null) props.surFin();
    } catch (e) {
      setErreur(messageDe(e, l));
    } finally {
      occupe.current = false;
      setEnCours(false);
    }
  };
  const enregistrer = () =>
    agir(() =>
      adresse
        ? patch
          ? props.carnet.modifier(adresse.id, patch)
          : Promise.resolve(undefined)
        : props.carnet.ajouter(corpsCreation(f)),
    );
  const supprimer = () => agir(() => props.carnet.supprimer(adresse!.id));

  return (
    <PageVerification
      titre={adresse ? l.modifierTitre : l.nouvelle}
      horsLigne={false}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surFin}
      pied={
        <BoutonPrincipal
          libelle={l.enregistrer}
          libelleAttente={l.enregistrer}
          enCours={enCours}
          actif={valide && !enCours}
          surAppui={() => void enregistrer()}
        />
      }
    >
      <FormulaireAdresse l={l} valeur={f} surChange={setF} />
      {erreur ? <MessageErreur texte={erreur} /> : null}
      {adresse ? (
        confirmer ? (
          <View style={styles.confirmation} accessibilityLiveRegion="polite">
            <Text style={styles.confirmationTexte}>
              {l.confirmer.replace('{nom}', nomAffiche(adresse.label, l))}
            </Text>
            <View style={styles.ligne}>
              <Pressable
                onPress={() => void supprimer()}
                disabled={enCours}
                accessibilityRole="button"
                style={styles.cible}
              >
                <Text style={styles.danger}>{l.confirmerOui}</Text>
              </Pressable>
              <Pressable
                onPress={() => setConfirmer(false)}
                accessibilityRole="button"
                style={styles.cible}
              >
                <Text style={styles.secondaireTexte}>{l.annuler}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <Pressable
            onPress={() => setConfirmer(true)}
            accessibilityRole="button"
            style={[styles.cible, styles.bloc]}
          >
            <Text style={styles.danger}>{l.supprimer}</Text>
          </Pressable>
        )
      ) : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  bloc: { marginTop: SPACING.m },
  vide: {
    fontSize: TYPOGRAPHY.body.size,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    color: PALETTE.texteSecondaire,
    marginBottom: SPACING.m,
  },
  compte: {
    marginTop: SPACING.s,
    fontSize: TYPOGRAPHY.small.size,
    color: PALETTE.texteSecondaire,
    textAlign: 'center',
  },
  secondaire: { marginTop: SPACING.m, minHeight: 44, justifyContent: 'center' },
  secondaireTexte: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
  danger: { fontSize: 15, fontWeight: '600', color: PALETTE.danger },
  cible: { minHeight: 44, justifyContent: 'center' },
  ligne: { flexDirection: 'row', gap: SPACING.l },
  confirmation: {
    marginTop: SPACING.l,
    padding: SPACING.m,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  confirmationTexte: { fontSize: TYPOGRAPHY.body.size, color: PALETTE.texte },
});
