/**
 * La grille « Tailles et quantités » — F1.2, design §2
 *
 * S'ouvre à la place de la fiche et y revient. L'écran ne fait que tenir un
 * `EtatGrille` (fonctions pures de `grille.ts`) ; l'appelant décide de ce que
 * « Valider » veut dire : rendre la grille à une fiche neuve, ou l'envoyer au
 * serveur pour un article existant (`PUT …/variantes`).
 */
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { article as contrat } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import { Libelle } from '../composants/controles.js';
import {
  ajouterCouleur,
  ajouterTaille,
  basculerCouleur,
  basculerTaille,
  blocagesDe,
  casesDe,
  colonnesDe,
  COULEURS_PROPOSEES,
  lignesDe,
  saisieDe,
  saisirQuantite,
  TAILLES_PROPOSEES,
  totaux,
  toutA,
  type EtatGrille,
} from '../grille.js';
import { useHorsLigne } from '../hooks/useHorsLigne.js';
import type { LibellesArticle } from '../libelles.js';

export function EcranGrille(props: {
  readonly l: LibellesArticle;
  readonly initial: EtatGrille;
  /** Les variantes de la dernière fiche lue : leur réservé borne les cases (RV-4). */
  readonly variantes: readonly contrat.VariantOwn[];
  /** « Valider » (fiche neuve) ou « Enregistrer » (article existant). */
  readonly libelleBouton: string;
  /** Rend une promesse quand l'appelant envoie : le bouton attend, l'erreur s'affiche. */
  readonly surValider: (etat: EtatGrille, cases: contrat.VariantCell[]) => Promise<void> | void;
  readonly surRetour: () => void;
  readonly messageErreur: (e: unknown) => string;
}) {
  const { l } = props;
  const [etat, setEtat] = useState(props.initial);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const horsLigne = useHorsLigne();

  const cases = casesDe(etat);
  const trop = cases !== null && contrat.problemeGrille(cases) === 'trop';
  const blocages = blocagesDe(etat, props.variantes);
  const pret = cases !== null && !trop && blocages.length === 0;
  const { variantes, pieces } = totaux(etat);
  const reserve = new Map(
    props.variantes.map((v) => [contrat.cleVariante(v.size, v.color), v.reserved]),
  );

  const valider = async () => {
    if (!cases) return;
    setEnvoi(true);
    setErreur(null);
    try {
      await props.surValider(etat, cases);
    } catch (e) {
      setErreur(props.messageErreur(e));
    } finally {
      setEnvoi(false);
    }
  };

  // Les tailles proposées, puis les libres déjà choisies (« 38 », « 4 ans »).
  const taillesAffichees = [
    ...TAILLES_PROPOSEES,
    ...etat.tailles.filter((t) => !(TAILLES_PROPOSEES as readonly string[]).includes(t)),
  ];
  const couleursProposees = COULEURS_PROPOSEES.filter((c) => !etat.couleurs.includes(c));

  return (
    <PageVerification
      titre={l.definirGrille}
      horsLigne={horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
      pied={
        <BoutonPrincipal
          libelle={props.libelleBouton}
          libelleAttente={l.enregistrement}
          enCours={envoi}
          actif={pret && !envoi}
          surAppui={() => void valider()}
        />
      }
    >
      <Libelle texte={l.tailles} />
      <View style={styles.puces}>
        {taillesAffichees.map((t) => (
          <Puce
            key={t}
            texte={t}
            cochee={etat.tailles.includes(t)}
            surAppui={() => setEtat((e) => basculerTaille(e, t))}
          />
        ))}
        <AjoutLibre
          l={l}
          exemple={l.nouvelleTaille}
          max={contrat.SIZE_MAX}
          surAjout={(t) => setEtat((e) => ajouterTaille(e, t))}
        />
      </View>

      <Libelle texte={l.couleurs} />
      <View style={styles.puces}>
        {etat.couleurs.map((c) => (
          <Puce key={c} texte={c} cochee surAppui={() => setEtat((e) => basculerCouleur(e, c))} />
        ))}
        {couleursProposees.map((c) => (
          <Puce
            key={c}
            texte={c}
            cochee={false}
            surAppui={() => setEtat((e) => basculerCouleur(e, c))}
          />
        ))}
        <AjoutLibre
          l={l}
          exemple={l.nouvelleCouleur}
          max={contrat.COLOR_MAX}
          surAjout={(c) => setEtat((e) => ajouterCouleur(e, c))}
        />
      </View>

      <ScrollView horizontal style={styles.tableau} contentContainerStyle={styles.tableauDedans}>
        <View>
          <View style={styles.rangee}>
            <View style={styles.enTeteTaille} />
            {colonnesDe(etat).map((c) => (
              <Text key={c || '—'} style={styles.enTeteCouleur} numberOfLines={1}>
                {c || l.quantite}
              </Text>
            ))}
          </View>
          {lignesDe(etat).map((t) => (
            <View key={t} style={styles.rangee}>
              <Text style={styles.enTeteTaille} numberOfLines={1}>
                {t === contrat.SIZE_ONE ? l.tailleUnique : t}
              </Text>
              {colonnesDe(etat).map((c) => {
                const saisie = saisieDe(etat, t, c);
                const reservees = reserve.get(contrat.cleVariante(t, c)) ?? 0;
                const sous = /^\d+$/.test(saisie) && Number(saisie) < reservees;
                return (
                  <View key={c || '—'} style={styles.cellule}>
                    <TextInput
                      value={saisie}
                      onChangeText={(v) => setEtat((e) => saisirQuantite(e, t, c, v))}
                      keyboardType="number-pad"
                      maxLength={4}
                      selectTextOnFocus
                      editable={!envoi}
                      accessibilityLabel={`${l.quantite} ${contrat.libelleVariante(t, c)}`}
                      style={[
                        styles.case,
                        saisie === '0' && styles.caseZero,
                        (sous || !/^\d+$/.test(saisie)) && styles.caseFautive,
                      ]}
                    />
                    {reservees > 0 ? (
                      <Text style={styles.reservees}>{l.reservees(reservees)}</Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.actions}>
        {[1, 0].map((n) => (
          <Pressable
            key={n}
            onPress={() => setEtat((e) => toutA(e, n))}
            accessibilityRole="button"
            style={styles.action}
          >
            <Text style={styles.texteAction}>{l.toutA(n)}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.resume} accessibilityLiveRegion="polite">
        {l.resumeGrille(variantes, pieces)}
      </Text>
      {trop ? <Text style={styles.alerte}>{l.tropDeVariantes}</Text> : null}
      {blocages.map((b) => (
        <Text key={b.libelle} style={styles.alerte}>
          {l.reserveesMin(b.libelle, b.reserved)}
        </Text>
      ))}
      {erreur ? <MessageErreur texte={erreur} /> : null}
    </PageVerification>
  );
}

/** Une puce de 40 de haut, pleine quand elle est cochée. */
function Puce(props: {
  readonly texte: string;
  readonly cochee: boolean;
  readonly surAppui: () => void;
}) {
  return (
    <Pressable
      onPress={props.surAppui}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: props.cochee }}
      style={[styles.puce, props.cochee && styles.puceCochee]}
    >
      <Text style={[styles.textePuce, props.cochee && styles.textePuceCochee]}>{props.texte}</Text>
    </Pressable>
  );
}

/** La puce « + » : un champ court, validé par la touche « Terminé » du clavier. */
function AjoutLibre(props: {
  readonly l: LibellesArticle;
  readonly exemple: string;
  readonly max: number;
  readonly surAjout: (valeur: string) => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [valeur, setValeur] = useState('');
  if (!ouvert) {
    return (
      <Pressable
        onPress={() => setOuvert(true)}
        accessibilityRole="button"
        accessibilityLabel={props.l.ajouter}
        style={[styles.puce, styles.pucePlus]}
      >
        <Text style={styles.textePuce}>+</Text>
      </Pressable>
    );
  }
  const finir = () => {
    if (valeur.trim().length > 0) props.surAjout(valeur);
    setValeur('');
    setOuvert(false);
  };
  return (
    <TextInput
      autoFocus
      value={valeur}
      onChangeText={setValeur}
      onSubmitEditing={finir}
      onBlur={finir}
      maxLength={props.max}
      placeholder={props.exemple}
      returnKeyType="done"
      accessibilityLabel={props.l.ajouter}
      style={[styles.puce, styles.champPuce]}
    />
  );
}

const styles = StyleSheet.create({
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.s },
  puce: {
    minHeight: 40,
    minWidth: 48,
    paddingHorizontal: ESPACE.m,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1,
    borderColor: PALETTE.texteSecondaire,
  },
  puceCochee: { backgroundColor: PALETTE.texte, borderColor: PALETTE.texte },
  pucePlus: { borderStyle: 'dashed' },
  champPuce: { minWidth: 120, fontSize: 15, color: PALETTE.texte },
  textePuce: { fontSize: 15, color: PALETTE.texte },
  textePuceCochee: { color: PALETTE.texteInverse, fontWeight: '600' },
  tableau: { marginTop: ESPACE.l },
  tableauDedans: { paddingBottom: ESPACE.s },
  rangee: { flexDirection: 'row', alignItems: 'flex-start', gap: ESPACE.s, marginBottom: ESPACE.s },
  enTeteTaille: {
    width: 88,
    minHeight: 48,
    textAlignVertical: 'center',
    paddingTop: 12,
    fontSize: 15,
    fontWeight: '600',
    color: PALETTE.texte,
  },
  enTeteCouleur: {
    width: 56,
    fontSize: 13,
    color: PALETTE.texteSecondaire,
    textAlign: 'center',
  },
  cellule: { width: 56, alignItems: 'center' },
  case: {
    width: 56,
    height: 48,
    borderRadius: RAYONS.case,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    textAlign: 'center',
    fontSize: 17,
    color: PALETTE.texte,
  },
  caseZero: { color: PALETTE.texteSecondaire },
  caseFautive: { borderColor: PALETTE.danger, borderWidth: 2 },
  reservees: { marginTop: 2, fontSize: 11, color: PALETTE.texteSecondaire },
  actions: { flexDirection: 'row', gap: ESPACE.l, marginTop: ESPACE.s },
  action: { minHeight: 48, justifyContent: 'center' },
  texteAction: { fontSize: 15, fontWeight: '600', color: PALETTE.texte },
  resume: { marginTop: ESPACE.s, fontSize: 15, color: PALETTE.texte },
  alerte: { marginTop: ESPACE.s, fontSize: 14, lineHeight: 20, color: PALETTE.danger },
});
