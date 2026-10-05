/**
 * La fiche « Nouvel article » ou la modification d'un article — F1.1, design §2
 *
 * Un seul écran défilant. Les photos partent dès qu'elles sont choisies (D2) ;
 * « Enregistrer » envoie la fiche sous une clé gardée tant que son contenu ne
 * change pas (D5) : un appui rejoué après une coupure rend le même article.
 */
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { article as contrat } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { ClientCatalogue } from '../api.js';
import {
  ChoixUnivers,
  Libelle,
  UNIVERS_OUVERTS,
  type UniversOuvert,
} from '../composants/controles.js';
import { SelecteurPhotos } from '../composants/SelecteurPhotos.js';
import { messageErreur } from '../erreur.js';
import { facultatif, lirePrix, lireQuantite, peutEnregistrer, saisiePrix } from '../formulaire.js';
import { useAjoutPhotos } from '../hooks/useAjoutPhotos.js';
import { useEnvoiUnique } from '../hooks/useEnvoiUnique.js';
import { useFilePhotos } from '../hooks/useFilePhotos.js';
import { useHorsLigne } from '../hooks/useHorsLigne.js';
import { phrasePourPublier, type LibellesArticle } from '../libelles.js';

export function EcranArticle(props: {
  readonly l: LibellesArticle;
  readonly client: ClientCatalogue;
  /** La fiche à modifier ; absente : un nouvel article. */
  readonly existant?: contrat.ArticleOwn;
  readonly surEnregistre: (fiche: contrat.ArticleOwn) => void;
  readonly surRetour: () => void;
}) {
  const { l, existant } = props;
  const [nom, setNom] = useState(existant?.name ?? '');
  const [prix, setPrix] = useState(existant ? saisiePrix(String(existant.priceAriary)) : '');
  const [quantite, setQuantite] = useState('1');
  const [univers, setUnivers] = useState<string>(
    existant?.universeKey ?? UNIVERS_OUVERTS[0]?.key ?? 'mode',
  );
  const [description, setDescription] = useState(existant?.description ?? '');
  const [marque, setMarque] = useState(existant?.brand ?? '');
  const [matiere, setMatiere] = useState(existant?.material ?? '');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const horsLigne = useHorsLigne();
  const unique = useEnvoiUnique();
  const photos = useFilePhotos(props.client);
  const { choisir } = useAjoutPhotos(photos.ajouter);
  const { charger } = photos;

  useEffect(() => {
    if (existant) charger(existant.photos.map((p) => ({ id: p.id, apercu: p.urls.list })));
  }, [existant, charger]);

  const pret =
    peutEnregistrer({
      nom,
      prix,
      photosPretes: photos.ids.length,
      photosEnCours: photos.enCours,
    }) &&
    (existant !== undefined || lireQuantite(quantite) !== null);
  // RA-2 — recalculé à la frappe, avec la même fonction que le serveur.
  const manque = contrat.missingToPublish({
    photoCount: photos.ids.length,
    name: nom,
    priceAriary: lirePrix(prix),
    categoryId: existant?.categoryId ?? null,
  });

  const enregistrer = async () => {
    const prixLu = lirePrix(prix);
    if (prixLu === null) return;
    setEnvoi(true);
    setErreur(null);
    try {
      const fiche = existant
        ? await (async () => {
            const patch: contrat.ArticlePatch = {
              name: nom.trim(),
              priceAriary: prixLu,
              photoIds: photos.ids,
              description: facultatif(description) ?? null,
              brand: facultatif(marque) ?? null,
              material: facultatif(matiere) ?? null,
            };
            return unique(patch, (cle) => props.client.modifier(existant.id, patch, cle));
          })()
        : await (async () => {
            const saisie: contrat.ArticleCreate = {
              universeKey: univers as contrat.ArticleCreate['universeKey'],
              name: nom.trim(),
              priceAriary: prixLu,
              photoIds: photos.ids,
              quantity: lireQuantite(quantite) ?? 0,
              ...(facultatif(description) ? { description: facultatif(description)! } : {}),
              ...(facultatif(marque) ? { brand: facultatif(marque)! } : {}),
              ...(facultatif(matiere) ? { material: facultatif(matiere)! } : {}),
            };
            return unique(saisie, (cle) => props.client.creer(saisie, cle));
          })();
      props.surEnregistre(fiche);
    } catch (e) {
      setErreur(messageErreur(l, e));
    } finally {
      setEnvoi(false);
    }
  };

  const texteLibre = (
    titre: string,
    valeur: string,
    surSaisie: (v: string) => void,
    max: number,
  ) => (
    <View style={styles.bloc}>
      <Text style={styles.titreChamp}>
        {titre} <Text style={styles.gris}>({l.facultatif})</Text>
      </Text>
      <TextInput
        value={valeur}
        onChangeText={surSaisie}
        maxLength={max}
        multiline={max > contrat.SHORT_TEXT_MAX}
        accessibilityLabel={titre}
        style={[styles.saisie, max > contrat.SHORT_TEXT_MAX && styles.saisieLongue]}
      />
    </View>
  );

  return (
    <PageVerification
      titre={existant ? existant.name : l.nouvel}
      horsLigne={horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
      pied={
        <View style={styles.pied}>
          {manque.length > 0 ? (
            <Text style={styles.gris}>{phrasePourPublier(l, manque)}</Text>
          ) : null}
          <BoutonPrincipal
            libelle={l.enregistrer}
            libelleAttente={l.enregistrement}
            enCours={envoi}
            actif={pret && !envoi}
            surAppui={() => void enregistrer()}
          />
        </View>
      }
    >
      <Libelle texte={l.photos} />
      <SelecteurPhotos
        l={l}
        file={photos.file}
        actif={!envoi}
        surAjouter={() => void choisir(contrat.PHOTOS_MAX - photos.file.length)}
        surRenvoyer={photos.renvoyer}
        surRetirer={photos.retirer}
        surPremiere={photos.premiere}
      />
      <ChampTexte
        label={l.nom}
        valeur={nom}
        exemple="Robe wax"
        enErreur={false}
        surSaisie={setNom}
        maxLength={contrat.NAME_MAX}
        returnKeyType="next"
      />
      <ChampTexte
        label={l.prix}
        valeur={prix}
        exemple="45 000"
        enErreur={prix.length > 0 && lirePrix(prix) === null}
        surSaisie={(v) => setPrix(saisiePrix(v))}
        keyboardType="number-pad"
        unite="Ar"
        returnKeyType="next"
      />
      {existant ? null : (
        <ChampTexte
          label={l.quantite}
          valeur={quantite}
          exemple="1"
          enErreur={lireQuantite(quantite) === null}
          surSaisie={(v) => setQuantite(v.replace(/\D/g, '').slice(0, 4))}
          keyboardType="number-pad"
        />
      )}
      {existant ? null : (
        <ChoixUnivers
          titre={l.univers}
          valeur={univers}
          surChoix={(u: UniversOuvert) => setUnivers(u)}
        />
      )}
      {texteLibre(l.description, description, setDescription, contrat.DESCRIPTION_MAX)}
      {texteLibre(l.marque, marque, setMarque, contrat.SHORT_TEXT_MAX)}
      {texteLibre(l.matiere, matiere, setMatiere, contrat.SHORT_TEXT_MAX)}
      {erreur ? <MessageErreur texte={erreur} /> : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  pied: { gap: ESPACE.s },
  bloc: { marginTop: ESPACE.m, gap: 6 },
  titreChamp: { fontSize: 14, fontWeight: '600', color: PALETTE.texte },
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire, fontWeight: '400' },
  saisie: {
    minHeight: 48,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYONS.champ,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    fontSize: 16,
    color: PALETTE.texte,
  },
  saisieLongue: { minHeight: 112, paddingTop: ESPACE.s, textAlignVertical: 'top' },
});
