/**
 * V2-2 — « Créer en lot » (F1.3)
 *
 * Trois temps, un seul écran :
 *
 * 1. **Photos** — jusqu'à 30, envoyées une à une sous leur clé (une photo
 *    échouée se renvoie seule, sans doublon), et un prix de départ commun ;
 * 2. **Complétion** — « 7 sur 30 complétés » : une fiche à la fois, le nom,
 *    le prix, la taille, la catégorie et l'état, **repris de la fiche
 *    précédente** ; « Suivant » enregistre, « Passer » y reviendra ;
 * 3. **Fini** — les brouillons attendent dans « Mes articles ».
 *
 * La création du lot part sous une clé gardée tant que son contenu ne change
 * pas : un appui rejoué après une coupure rend le même lot.
 */
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { article as contrat } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonDestructifPlein, BoutonTexte } from '../../../composants/boutons.js';
import { BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { DialogueConfirmation } from '../../../composants/dialogue.js';
import { IconeSortie } from '../../../composants/icones.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import type { ClientCatalogue } from '../api.js';
import { UNIVERS_OUVERTS } from '../composants/controles.js';
import { SelecteurEtatVetement } from '../composants/SelecteurEtatVetement.js';
import { SelecteurPhotos } from '../composants/SelecteurPhotos.js';
import { messageErreur } from '../erreur.js';
import { cheminCategorie } from '../etat-vue.js';
import { lirePrix, saisiePrix } from '../formulaire.js';
import { useAjoutPhotos } from '../hooks/useAjoutPhotos.js';
import { useCategories } from '../hooks/useCatalogue.js';
import { useFilePhotos } from '../hooks/useFilePhotos.js';
import { useHorsLigne } from '../hooks/useHorsLigne.js';
import type { LibellesArticle } from '../libelles.js';
import {
  grilleLot,
  patchLot,
  prochaineFiche,
  progression,
  saisieDepart,
  saisieValide,
  type SaisieLot,
} from '../lot-vue.js';
import { EcranCategorie } from './EcranCategorie.js';

const UNIVERS = (UNIVERS_OUVERTS[0]?.key ?? 'mode') as contrat.ArticleBatch['universeKey'];

export function EcranLot(props: {
  readonly l: LibellesArticle;
  readonly langue: ScreenLanguage;
  readonly client: ClientCatalogue;
  readonly surFini: () => void;
  readonly surRetour: () => void;
}) {
  const { l } = props;
  const horsLigne = useHorsLigne();
  const unique = useEnvoiUnique();
  const photos = useFilePhotos(props.client);
  const { choisir } = useAjoutPhotos(photos.ajouter);
  const [prixDepart, setPrixDepart] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // La file de complétion : les fiches créées, la courante, les complétées.
  const [fiches, setFiches] = useState<readonly contrat.ArticleOwn[]>([]);
  const [index, setIndex] = useState(0);
  const [faites, setFaites] = useState<ReadonlySet<string>>(new Set());
  const [saisie, setSaisie] = useState<SaisieLot | null>(null);
  const [precedente, setPrecedente] = useState<SaisieLot | null>(null);
  const [categorieOuverte, setCategorieOuverte] = useState(false);
  const [fini, setFini] = useState(false);
  // Revue UX V2 — « Retour » avec des photos choisies : on demande avant de les perdre.
  const [quitter, setQuitter] = useState(false);
  const categories = useCategories(props.client, UNIVERS);

  const ids = fiches.map((f) => f.id);
  const fiche = fiches[index];
  const echecs = photos.file.filter((p) => p.etat === 'echec').length;
  const prixLu = lirePrix(prixDepart);

  const creerLot = async () => {
    if (prixLu === null || photos.ids.length === 0) return;
    setEnvoi(true);
    setErreur(null);
    try {
      const corps: contrat.ArticleBatch = {
        universeKey: UNIVERS,
        priceAriary: prixLu,
        quantity: 1,
        photoIds: photos.ids,
      };
      const lot = await unique(corps, (cle) => props.client.creerLot(corps, cle));
      const premiere = lot.articles[0];
      if (!premiere) return;
      setFiches(lot.articles);
      setIndex(0);
      setSaisie(saisieDepart(premiere, null));
    } catch (e) {
      setErreur(messageErreur(l, e));
    } finally {
      setEnvoi(false);
    }
  };

  /** Ouvre la fiche `k`, la saisie reprise de `reprise`. */
  const ouvrir = (k: number, reprise: SaisieLot | null) => {
    const f = fiches[k];
    if (!f) return;
    setIndex(k);
    setSaisie(saisieDepart(f, reprise));
    setErreur(null);
  };

  const suivant = async () => {
    if (!fiche || !saisie || !saisieValide(saisie)) return;
    setEnvoi(true);
    setErreur(null);
    try {
      let a = fiche;
      const patch = patchLot(saisie, a);
      if (patch) {
        a = await unique({ id: a.id, patch }, (cle) => props.client.modifier(fiche.id, patch, cle));
      }
      const grille = grilleLot(saisie, a);
      // D5 — sans clé : des quantités cibles, rejouer ne change rien.
      if (grille) a = await props.client.fixerGrille(a.id, grille);
      const misAJour = fiches.map((f) => (f.id === a.id ? a : f));
      const apres = new Set(faites).add(a.id);
      setFiches(misAJour);
      setFaites(apres);
      setPrecedente(saisie);
      const k = prochaineFiche(ids, apres, index);
      if (k === null) {
        setFini(true);
      } else {
        const f = misAJour[k];
        if (f) {
          setIndex(k);
          setSaisie(saisieDepart(f, saisie));
        }
      }
    } catch (e) {
      setErreur(messageErreur(l, e));
    } finally {
      setEnvoi(false);
    }
  };

  const passer = () => {
    const k = prochaineFiche(ids, faites, index);
    if (k !== null && k !== index) ouvrir(k, precedente);
  };

  // ── La catégorie, à la place de la fiche ───────────────────────────────
  if (categorieOuverte && saisie) {
    return (
      <EcranCategorie
        l={l}
        langue={props.langue}
        client={props.client}
        univers={fiche?.universeKey ?? UNIVERS}
        valeur={saisie.categorie}
        surChoix={(id) => {
          setSaisie({ ...saisie, categorie: id });
          setCategorieOuverte(false);
        }}
        surRetour={() => setCategorieOuverte(false)}
      />
    );
  }

  // ── 3. Fini ────────────────────────────────────────────────────────────
  if (fini) {
    return (
      <PageVerification
        titre={l.lot}
        horsLigne={horsLigne}
        texteHorsLigne={l.horsLigne}
        surRetour={props.surFini}
        pied={
          <BoutonPrincipal
            libelle={l.terminer}
            libelleAttente={l.terminer}
            enCours={false}
            actif
            surAppui={props.surFini}
          />
        }
      >
        <Text style={styles.fort}>
          {l.lotProgression.replace('{k}', String(faites.size)).replace('{n}', String(ids.length))}
        </Text>
        <Text style={styles.gris}>{l.lotFini}</Text>
      </PageVerification>
    );
  }

  // ── 2. Complétion ──────────────────────────────────────────────────────
  if (fiche && saisie) {
    const p = progression(ids, faites);
    const chemin =
      categories.etat.etat === 'pret'
        ? cheminCategorie(categories.etat.donnee, saisie.categorie, props.langue)
        : null;
    const photo = fiche.photos[0];
    return (
      <PageVerification
        titre={l.lot}
        horsLigne={horsLigne}
        texteHorsLigne={l.horsLigne}
        surRetour={props.surFini}
        pied={
          <View style={styles.pied}>
            {erreur ? <MessageErreur texte={erreur} /> : null}
            <BoutonPrincipal
              libelle={l.suivant}
              libelleAttente={l.enregistrement}
              enCours={envoi}
              actif={saisieValide(saisie) && !envoi}
              surAppui={() => void suivant()}
            />
            <View style={styles.rangee}>
              <Pressable
                onPress={passer}
                disabled={envoi}
                accessibilityRole="button"
                style={styles.secondaire}
              >
                <Text style={styles.secondaireTexte}>{l.passer}</Text>
              </Pressable>
              <Pressable
                onPress={props.surFini}
                disabled={envoi}
                accessibilityRole="button"
                style={styles.secondaire}
              >
                <Text style={styles.secondaireTexte}>{l.terminer}</Text>
              </Pressable>
            </View>
          </View>
        }
      >
        <Text style={styles.fort} accessibilityRole="header">
          {l.lotProgression.replace('{k}', String(p.faites)).replace('{n}', String(p.total))}
        </Text>
        <View style={styles.barre} accessibilityElementsHidden>
          <View style={[styles.barrePleine, { flex: p.faites }]} />
          <View style={{ flex: Math.max(0, p.total - p.faites) }} />
        </View>
        {photo ? (
          <Image
            source={{ uri: photo.urls.detail }}
            style={styles.grande}
            accessibilityIgnoresInvertColors
          />
        ) : null}
        <ChampTexte
          label={l.nom}
          valeur={saisie.nom}
          exemple="Robe wax"
          enErreur={saisie.nom.trim().length === 0}
          surSaisie={(nom) => setSaisie({ ...saisie, nom })}
          maxLength={contrat.NAME_MAX}
        />
        <ChampTexte
          label={l.prix}
          valeur={saisie.prix}
          exemple="45 000"
          enErreur={saisie.prix.length > 0 && lirePrix(saisie.prix) === null}
          surSaisie={(v) => setSaisie({ ...saisie, prix: saisiePrix(v) })}
          keyboardType="number-pad"
          unite="Ar"
        />
        <ChampTexte
          label={`${l.taille} (${l.facultatif})`}
          valeur={saisie.taille}
          exemple="M"
          enErreur={false}
          surSaisie={(taille) => setSaisie({ ...saisie, taille })}
          maxLength={contrat.SIZE_MAX}
          autoCapitalize="characters"
        />
        <Pressable
          onPress={() => setCategorieOuverte(true)}
          disabled={envoi}
          accessibilityRole="button"
          accessibilityHint={chemin ?? l.aChoisir}
          style={styles.lien}
        >
          <Text style={styles.lienTexte}>{l.categorie} ›</Text>
          <Text style={styles.gris}>{chemin ?? l.aChoisir}</Text>
        </Pressable>
        <Text style={styles.titreChamp}>{l.etatArticle}</Text>
        <SelecteurEtatVetement
          l={l}
          valeur={saisie.condition}
          surChoix={(condition) => setSaisie({ ...saisie, condition })}
        />
      </PageVerification>
    );
  }

  // ── 1. Photos ──────────────────────────────────────────────────────────
  const n = photos.ids.length;
  return (
    <PageVerification
      titre={l.lot}
      horsLigne={horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={photos.file.length > 0 ? () => setQuitter(true) : props.surRetour}
      pied={
        <View style={styles.pied}>
          {erreur ? <MessageErreur texte={erreur} /> : null}
          <BoutonPrincipal
            libelle={l.lotCreer(n)}
            libelleAttente={l.enregistrement}
            enCours={envoi}
            actif={n > 0 && photos.enCours === 0 && prixLu !== null && !envoi}
            surAppui={() => void creerLot()}
          />
        </View>
      }
    >
      <Text style={styles.gris}>{l.lotAide}</Text>
      <SelecteurPhotos
        l={l}
        file={photos.file}
        actif={!envoi}
        surAjouter={() => void choisir(contrat.BATCH_MAX - photos.file.length)}
        surRenvoyer={photos.renvoyer}
        surRetirer={photos.retirer}
        surPremiere={photos.premiere}
        max={contrat.BATCH_MAX}
        lot
      />
      {photos.file.length === 0 ? (
        <Pressable
          onPress={() => void choisir(contrat.BATCH_MAX)}
          accessibilityRole="button"
          style={styles.lien}
        >
          <Text style={styles.lienTexte}>+ {l.lotChoisir}</Text>
        </Pressable>
      ) : null}
      {photos.enCours > 0 ? (
        <Text style={styles.gris}>{l.lotEnvoi.replace('{n}', String(photos.enCours))}</Text>
      ) : null}
      {echecs > 0 ? <Text style={styles.alerte}>{l.lotEchecs}</Text> : null}
      <ChampTexte
        label={l.lotPrix}
        valeur={prixDepart}
        exemple="25 000"
        enErreur={prixDepart.length > 0 && prixLu === null}
        surSaisie={(v) => setPrixDepart(saisiePrix(v))}
        keyboardType="number-pad"
        unite="Ar"
      />
      <DialogueConfirmation
        visible={quitter}
        titre={l.lotQuitterTitre}
        icone={<IconeSortie taille={22} couleur={PALETTE.danger} />}
        surFermeture={() => setQuitter(false)}
        actions={
          <>
            <BoutonTexte texte={l.lotRester} surAppui={() => setQuitter(false)} />
            <BoutonDestructifPlein
              texte={l.lotQuitter}
              enCours={false}
              actif
              surAppui={() => {
                setQuitter(false);
                props.surRetour();
              }}
            />
          </>
        }
      >
        <Text style={styles.dialogueTexte}>{l.lotQuitterTexte}</Text>
      </DialogueConfirmation>
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  pied: { gap: ESPACE.s },
  rangee: { flexDirection: 'row', gap: ESPACE.s },
  secondaire: { flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  secondaireTexte: { fontSize: 16, fontWeight: '600', color: PALETTE.texte },
  fort: { fontSize: 18, fontWeight: '700', color: PALETTE.texte },
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  alerte: { fontSize: 14, lineHeight: 20, color: PALETTE.danger },
  titreChamp: {
    marginTop: ESPACE.m,
    marginBottom: 6,
    fontSize: 14,
    fontWeight: '600',
    color: PALETTE.texte,
  },
  barre: {
    flexDirection: 'row',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: PALETTE.fondBandeau,
    marginVertical: ESPACE.s,
  },
  barrePleine: { backgroundColor: PALETTE.action },
  grande: { width: '100%', aspectRatio: 1, borderRadius: RAYONS.case },
  lien: { marginTop: ESPACE.m, minHeight: 56, justifyContent: 'center', gap: 2 },
  lienTexte: { fontSize: 16, color: PALETTE.texte, fontWeight: '600' },
  dialogueTexte: { fontSize: 15, lineHeight: 22, color: PALETTE.texte },
});
