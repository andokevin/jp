/**
 * L'écran « Stock » — F1.6, design §1 à §4
 *
 * Une ligne par variante, la plus basse en premier. Le compteur prépare un
 * DISPONIBLE cible ; « Enregistrer » l'envoie avec un motif et le stock vu
 * (RS-3, RS-4). Toucher la ligne déplie le seuil et l'historique.
 */
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { stock as contrat, type Page } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { ClientCatalogue } from '../api.js';
import { Compteur } from '../composants/controles.js';
import { messageErreur } from '../erreur.js';
import { useHorsLigne } from '../hooks/useHorsLigne.js';
import { useStock } from '../hooks/useStock.js';
import type { LibellesArticle } from '../libelles.js';
import {
  correction,
  dateCourte,
  libelleMouvement,
  motifsPermis,
  puceEtat,
  titreLigne,
} from '../stock-vue.js';

export function EcranStock(props: {
  readonly l: LibellesArticle;
  readonly client: ClientCatalogue;
  readonly surRetour: () => void;
}) {
  const { l, client } = props;
  const horsLigne = useHorsLigne();
  const s = useStock(client);
  const [ouverte, setOuverte] = useState<string | null>(null);

  return (
    <PageVerification
      titre={l.stock}
      horsLigne={horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      <View style={styles.filtres} accessibilityRole="tablist">
        {contrat.STOCK_FILTERS.map((f) => {
          const choisi = f === s.filtre;
          return (
            <Pressable
              key={f}
              onPress={() => s.setFiltre(f)}
              accessibilityRole="tab"
              accessibilityState={{ selected: choisi }}
              style={[styles.filtre, choisi && styles.filtreChoisi]}
            >
              <Text style={[styles.texteFiltre, choisi && styles.texteFiltreChoisi]}>
                {l.filtres[f]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {s.etat.etat === 'chargement' ? <Text style={styles.gris}>{l.chargement}</Text> : null}
      {s.etat.etat === 'erreur' ? (
        <View>
          <MessageErreur texte={messageErreur(l, s.etat.erreur)} />
          <Pressable onPress={s.recharger} accessibilityRole="button" style={styles.lien}>
            <Text style={styles.texteLien}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : null}
      {s.etat.etat === 'pret' && s.etat.lignes.length === 0 ? (
        <Text style={styles.gris}>{s.filtre === 'all' ? l.aucunArticle : l.aucuneVariante}</Text>
      ) : null}
      {s.etat.etat === 'pret'
        ? s.etat.lignes.map((ligne) => (
            <LigneStock
              key={ligne.variantId}
              l={l}
              client={client}
              ligne={ligne}
              ouverte={ouverte === ligne.variantId}
              surBasculer={() =>
                setOuverte((o) => (o === ligne.variantId ? null : ligne.variantId))
              }
              surRelue={s.remplacer}
              surPerimee={s.recharger}
            />
          ))
        : null}
      {s.etat.etat === 'pret' && s.etat.suite ? (
        <Pressable onPress={s.plus} accessibilityRole="button" style={styles.lien}>
          <Text style={styles.texteLien}>{l.voirPlus}</Text>
        </Pressable>
      ) : null}
    </PageVerification>
  );
}

function LigneStock(props: {
  readonly l: LibellesArticle;
  readonly client: ClientCatalogue;
  readonly ligne: contrat.StockRow;
  readonly ouverte: boolean;
  readonly surBasculer: () => void;
  readonly surRelue: (ligne: contrat.StockRow) => void;
  readonly surPerimee: () => void;
}) {
  const { l, ligne } = props;
  const [cible, setCible] = useState(ligne.available);
  const [motif, setMotif] = useState<contrat.ManualReason | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // Une ligne relue (autre disponible) repart de sa nouvelle valeur ; le
  // message d'un refus, lui, reste affiché.
  useEffect(() => setCible(ligne.available), [ligne.available]);
  const ecart = cible - ligne.available;
  const permis = motifsPermis(ecart);
  // Le sens propose le motif ; un motif choisi contre le sens est oublié.
  const motifRetenu = motif && permis.includes(motif) ? motif : contrat.motifParDefaut(ecart);
  const puce = puceEtat(l, ligne);

  const enregistrer = async () => {
    setEnvoi(true);
    setErreur(null);
    try {
      props.surRelue(
        await props.client.corrigerStock(ligne.variantId, correction(ligne, cible, motifRetenu)),
      );
    } catch (e) {
      setErreur(messageErreur(l, e));
      // RS-4 — le stock a bougé : la liste est relue, la ligne repart de la vérité.
      props.surPerimee();
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <View style={styles.ligne}>
      <Pressable
        onPress={props.surBasculer}
        accessibilityRole="button"
        accessibilityState={{ expanded: props.ouverte }}
        style={styles.entete}
      >
        {ligne.photo ? (
          <Image
            source={{ uri: ligne.photo }}
            style={styles.vignette}
            accessibilityIgnoresInvertColors
          />
        ) : (
          <View style={[styles.vignette, styles.vignetteVide]} />
        )}
        <View style={styles.textes}>
          <Text style={styles.titre} numberOfLines={1}>
            {titreLigne(ligne)}
          </Text>
          <Text style={styles.gris}>{l.enStockReserve(ligne.stock, ligne.reserved)}</Text>
          {puce ? (
            <Text style={[styles.puce, puce.ton === 'danger' ? styles.danger : styles.attention]}>
              {puce.texte}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Compteur
        libelle={titreLigne(ligne)}
        valeur={cible}
        min={0}
        max={9999 - ligne.reserved}
        surChange={setCible}
      />
      {ecart !== 0 ? (
        <View style={styles.modif}>
          <View style={styles.puces}>
            {contrat.MANUAL_REASONS.map((m) => {
              const actif = permis.includes(m);
              const choisi = m === motifRetenu;
              return (
                <Pressable
                  key={m}
                  onPress={() => setMotif(m)}
                  disabled={!actif}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: choisi, disabled: !actif }}
                  style={[styles.motif, choisi && styles.motifChoisi, !actif && styles.eteint]}
                >
                  <Text style={[styles.texteMotif, choisi && styles.texteMotifChoisi]}>
                    {l.motifs[m]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.boutons}>
            <Pressable
              onPress={() => setCible(ligne.available)}
              accessibilityRole="button"
              style={styles.lien}
            >
              <Text style={styles.texteLien}>{l.annuler}</Text>
            </Pressable>
            <View style={styles.flex}>
              <BoutonPrincipal
                libelle={l.enregistrer}
                libelleAttente={l.enregistrement}
                enCours={envoi}
                actif={!envoi}
                surAppui={() => void enregistrer()}
              />
            </View>
          </View>
        </View>
      ) : null}
      {erreur ? <MessageErreur texte={erreur} /> : null}
      {props.ouverte ? (
        <Depliee l={l} client={props.client} ligne={ligne} surRelue={props.surRelue} />
      ) : null}
    </View>
  );
}

/** Design §2 — le seuil, puis l'historique de la variante. */
function Depliee(props: {
  readonly l: LibellesArticle;
  readonly client: ClientCatalogue;
  readonly ligne: contrat.StockRow;
  readonly surRelue: (ligne: contrat.StockRow) => void;
}) {
  const { l, client, ligne } = props;
  const [seuil, setSeuil] = useState(ligne.threshold);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [historique, setHistorique] = useState<Page<contrat.StockMovement> | null>(null);

  useEffect(() => {
    let vivant = true;
    void client.mouvements(ligne.variantId).then(
      (page) => vivant && setHistorique(page),
      (e: unknown) => vivant && setErreur(messageErreur(l, e)),
    );
    return () => {
      vivant = false;
    };
  }, [client, l, ligne.variantId, ligne.stock]);

  const enregistrerSeuil = async () => {
    setEnvoi(true);
    setErreur(null);
    try {
      props.surRelue(await client.fixerSeuil(ligne.variantId, seuil));
    } catch (e) {
      setErreur(messageErreur(l, e));
    } finally {
      setEnvoi(false);
    }
  };

  const plusAncien = async () => {
    if (!historique?.curseurSuivant) return;
    const suite = await client.mouvements(ligne.variantId, historique.curseurSuivant);
    setHistorique({
      elements: [...historique.elements, ...suite.elements],
      curseurSuivant: suite.curseurSuivant,
    });
  };

  return (
    <View style={styles.depliee}>
      <Text style={styles.sousTitre}>{l.seuil}</Text>
      <Compteur
        libelle={l.seuil}
        valeur={seuil}
        min={0}
        max={contrat.THRESHOLD_MAX}
        surChange={setSeuil}
      />
      {seuil !== ligne.threshold ? (
        <BoutonPrincipal
          libelle={l.enregistrerSeuil}
          libelleAttente={l.enregistrement}
          enCours={envoi}
          actif={!envoi}
          surAppui={() => void enregistrerSeuil()}
        />
      ) : null}
      <Text style={styles.sousTitre}>{l.historique}</Text>
      {historique === null && !erreur ? <Text style={styles.gris}>{l.chargement}</Text> : null}
      {historique?.elements.map((m) => (
        <Text key={m.id} style={styles.mouvement}>
          {dateCourte(l, m.createdAt)} · {libelleMouvement(l, m)}
        </Text>
      ))}
      {historique?.curseurSuivant ? (
        <Pressable onPress={() => void plusAncien()} accessibilityRole="button" style={styles.lien}>
          <Text style={styles.texteLien}>{l.plusAncien}</Text>
        </Pressable>
      ) : null}
      {erreur ? <MessageErreur texte={erreur} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  filtres: { flexDirection: 'row', gap: ESPACE.s, marginBottom: ESPACE.m, flexWrap: 'wrap' },
  filtre: {
    minHeight: 40,
    paddingHorizontal: ESPACE.m,
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1,
    borderColor: PALETTE.texteSecondaire,
  },
  filtreChoisi: { backgroundColor: PALETTE.texte, borderColor: PALETTE.texte },
  texteFiltre: { fontSize: 15, color: PALETTE.texte },
  texteFiltreChoisi: { color: PALETTE.texteInverse, fontWeight: '600' },
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  lien: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  texteLien: { fontSize: 16, fontWeight: '600', color: PALETTE.texte },
  ligne: {
    paddingVertical: ESPACE.m,
    gap: ESPACE.s,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.bordure,
  },
  entete: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.m },
  vignette: { width: 48, height: 48, borderRadius: RAYONS.case / 2 },
  vignetteVide: { backgroundColor: PALETTE.fondBandeau },
  textes: { flex: 1, gap: 2, alignItems: 'flex-start' },
  titre: { fontSize: 16, fontWeight: '600', color: PALETTE.texte },
  puce: {
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: ESPACE.s,
    paddingVertical: 2,
    borderRadius: RAYONS.pilule,
    overflow: 'hidden',
  },
  danger: { color: PALETTE.danger, backgroundColor: PALETTE.fondDanger },
  attention: { color: PALETTE.texte, backgroundColor: PALETTE.fondBandeau },
  modif: { gap: ESPACE.s },
  puces: { flexDirection: 'row', gap: ESPACE.s, flexWrap: 'wrap' },
  motif: {
    minHeight: 40,
    paddingHorizontal: ESPACE.m,
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1,
    borderColor: PALETTE.texteSecondaire,
  },
  motifChoisi: { backgroundColor: PALETTE.texte, borderColor: PALETTE.texte },
  eteint: { opacity: 0.4 },
  texteMotif: { fontSize: 15, color: PALETTE.texte },
  texteMotifChoisi: { color: PALETTE.texteInverse, fontWeight: '600' },
  boutons: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.m },
  flex: { flex: 1 },
  depliee: { gap: ESPACE.s, paddingTop: ESPACE.s },
  sousTitre: { marginTop: ESPACE.s, fontSize: 14, fontWeight: '600', color: PALETTE.texte },
  mouvement: { fontSize: 15, lineHeight: 22, color: PALETTE.texte },
});
