/**
 * La fiche « Nouvel article » ou la modification d'un article — F1.1, design §2
 *
 * Un seul écran défilant. Les photos partent dès qu'elles sont choisies (D2) ;
 * « Enregistrer » envoie la fiche sous une clé gardée tant que son contenu ne
 * change pas (D5) : un appui rejoué après une coupure rend le même article.
 *
 * F1.2 — « Tailles et quantités » ouvre la grille à la place de la fiche.
 * Nouvel article : la grille revient à la fiche et part avec elle (`variants`
 * au lieu de `quantity`). Article existant : elle part seule (`PUT`).
 *
 * F1.7 — « Catégorie » ouvre le choix à la place de la fiche ; pour un
 * article existant, la pastille d'état et les boutons des transitions
 * permises (« Mettre en ligne », « Masquer », « Repasser en brouillon »).
 *
 * V2-2 — pour un article existant : la promotion (F1.9 ; pendant elle, le
 * prix ne se change que par elle) et « Dupliquer » (F1.8).
 */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { article as contrat, measure } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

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
import { PastilleEtat } from '../composants/PastilleEtat.js';
import { SaisieMesures } from '../composants/SaisieMesures.js';
import { SelecteurEtatVetement } from '../composants/SelecteurEtatVetement.js';
import { SelecteurPhotos } from '../composants/SelecteurPhotos.js';
import { messageErreur } from '../erreur.js';
import { actionsEtat, cheminCategorie, etatAffiche, explicationEtat } from '../etat-vue.js';
import {
  facultatif,
  formaterPrix,
  lirePrix,
  lireQuantite,
  peutEnregistrer,
  saisiePrix,
} from '../formulaire.js';
import { FeuillePromo } from '../composants/FeuillePromo.js';
import { dateCourte } from '../promo-vue.js';
import {
  casesDe,
  depuisVariantes,
  estSimple,
  grilleSimple,
  phraseGrille,
  saisieDe,
  type EtatGrille,
} from '../grille.js';
import { useAjoutPhotos } from '../hooks/useAjoutPhotos.js';
import { useCategories } from '../hooks/useCatalogue.js';
import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import { useFilePhotos } from '../hooks/useFilePhotos.js';
import { useHorsLigne } from '../hooks/useHorsLigne.js';
import { phrasePourPublier, type LibellesArticle } from '../libelles.js';
import {
  depuisMesures,
  lireMesures,
  mesuresValides,
  type SaisieMesures as Saisie,
} from '../mesures-vue.js';
import { EcranCategorie } from './EcranCategorie.js';
import { EcranGrille } from './EcranGrille.js';

export function EcranArticle(props: {
  readonly l: LibellesArticle;
  /** F1.7 — la langue de l'écran (libellés de catégorie). */
  readonly langue: ScreenLanguage;
  readonly client: ClientCatalogue;
  /** La fiche à modifier ; absente : un nouvel article. */
  readonly existant?: contrat.ArticleOwn;
  readonly surEnregistre: (fiche: contrat.ArticleOwn) => void;
  readonly surRetour: () => void;
  /** V2-2 (F1.8) — la copie créée ; absente : pas de « Dupliquer ». */
  readonly surDuplique?: (copie: contrat.ArticleOwn) => void;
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
  // F1.2 — la dernière fiche lue (la grille d'un article existant la renvoie),
  // la grille d'un nouvel article (`null` : le champ « Quantité » suffit), et
  // la grille ouverte à la place de la fiche.
  const [courant, setCourant] = useState(existant);
  const [grille, setGrille] = useState<EtatGrille | null>(null);
  const [grilleOuverte, setGrilleOuverte] = useState(false);
  // F1.7 — la catégorie choisie (envoyée avec la fiche), son écran de choix,
  // et le changement d'état en cours.
  const [categorie, setCategorie] = useState<string | null>(existant?.categoryId ?? null);
  const [categorieOuverte, setCategorieOuverte] = useState(false);
  const [envoiEtat, setEnvoiEtat] = useState(false);
  const [erreurEtat, setErreurEtat] = useState<string | null>(null);
  const categories = useCategories(props.client, univers);
  // F1.18 — l'état (facultatif) et les mesures du gabarit de la catégorie.
  const [condition, setCondition] = useState<contrat.ClothingCondition | null>(
    existant?.condition ?? null,
  );
  const [saisieMesures, setSaisieMesures] = useState<Saisie>(() =>
    depuisMesures(existant?.measurements),
  );
  // F1.15 (D6) — l'achat depuis la fiche, coupable par la propriétaire.
  const [achatFiche, setAchatFiche] = useState(existant?.directPurchase ?? true);
  // V2-2 — la feuille « Promotion », et la copie en cours.
  const [promoOuverte, setPromoOuverte] = useState(false);
  const [envoiPromo, setEnvoiPromo] = useState(false);
  const [erreurPromo, setErreurPromo] = useState<string | null>(null);
  const [envoiCopie, setEnvoiCopie] = useState(false);
  const horsLigne = useHorsLigne();
  const unique = useEnvoiUnique();
  const photos = useFilePhotos(props.client);
  const { choisir } = useAjoutPhotos(photos.ajouter);
  const { charger } = photos;

  useEffect(() => {
    if (existant) charger(existant.photos.map((p) => ({ id: p.id, apercu: p.urls.list })));
  }, [existant, charger]);

  // F1.18 — lues pour la catégorie choisie, avec la règle du serveur : une
  // valeur hors bornes éteint « Enregistrer » dès la frappe (design §2).
  const mesures = lireMesures(saisieMesures, categorie);
  const pret =
    peutEnregistrer({
      nom,
      prix,
      photosPretes: photos.ids.length,
      photosEnCours: photos.enCours,
    }) &&
    mesuresValides(mesures) &&
    (existant !== undefined || grille !== null || lireQuantite(quantite) !== null);
  // RA-2 — recalculé à la frappe, avec la même fonction que le serveur.
  const manque = contrat.missingToPublish({
    photoCount: photos.ids.length,
    name: nom,
    priceAriary: lirePrix(prix),
    categoryId: categorie,
  });
  const chemin =
    categories.etat.etat === 'pret'
      ? cheminCategorie(categories.etat.donnee, categorie, props.langue)
      : null;

  const changerEtat = async (vers: contrat.SettableStatus) => {
    if (!courant) return;
    setEnvoiEtat(true);
    setErreurEtat(null);
    try {
      // D5 — sans clé : l'état cible, rejouer ne change rien.
      setCourant(await props.client.changerEtat(courant.id, vers));
    } catch (e) {
      setErreurEtat(messageErreur(l, e));
    } finally {
      setEnvoiEtat(false);
    }
  };
  // V2-2 (F1.9) — la promotion change le prix payé : le champ suit la fiche rendue.
  const appliquerPromo = async (envoyer: () => Promise<contrat.ArticleOwn>) => {
    setEnvoiPromo(true);
    setErreurPromo(null);
    try {
      const fiche = await envoyer();
      setCourant(fiche);
      setPrix(saisiePrix(String(fiche.priceAriary)));
      setPromoOuverte(false);
    } catch (e) {
      setErreurPromo(messageErreur(l, e));
    } finally {
      setEnvoiPromo(false);
    }
  };
  const dupliquer = async () => {
    if (!courant || !props.surDuplique) return;
    setEnvoiCopie(true);
    setErreurEtat(null);
    try {
      props.surDuplique(
        await unique({ copie: courant.id }, (cle) => props.client.dupliquer(courant.id, cle)),
      );
    } catch (e) {
      setErreurEtat(messageErreur(l, e));
    } finally {
      setEnvoiCopie(false);
    }
  };

  const etatGrille: EtatGrille = courant
    ? depuisVariantes(courant.variants)
    : (grille ?? grilleSimple(lireQuantite(quantite) ?? 0));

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
              // V2-2 — pendant une promotion, le prix se change par elle (409 sinon).
              ...(courant?.promo ? {} : { priceAriary: prixLu }),
              photoIds: photos.ids,
              description: facultatif(description) ?? null,
              brand: facultatif(marque) ?? null,
              material: facultatif(matiere) ?? null,
              ...(categorie !== (courant?.categoryId ?? null) ? { categoryId: categorie } : {}),
              condition,
              // Revue — seulement si elles ont changé : un changement de catégorie
              // seul ne les efface pas en silence ; le serveur revalide la paire
              // et refuse si elles ne conviennent plus (RF-2).
              ...(measure.memesMesures(mesures.mesures, courant?.measurements)
                ? {}
                : { measurements: mesures.mesures }),
              ...(achatFiche !== (courant?.directPurchase ?? true)
                ? { directPurchase: achatFiche }
                : {}),
            };
            return unique(patch, (cle) => props.client.modifier(existant.id, patch, cle));
          })()
        : await (async () => {
            const saisie: contrat.ArticleCreate = {
              universeKey: univers as contrat.ArticleCreate['universeKey'],
              name: nom.trim(),
              priceAriary: prixLu,
              photoIds: photos.ids,
              ...(grille
                ? { variants: casesDe(grille) ?? [] }
                : { quantity: lireQuantite(quantite) ?? 0 }),
              ...(categorie ? { categoryId: categorie } : {}),
              ...(condition ? { condition } : {}),
              ...(mesures.mesures ? { measurements: mesures.mesures } : {}),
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

  if (categorieOuverte) {
    return (
      <EcranCategorie
        l={l}
        langue={props.langue}
        client={props.client}
        univers={univers}
        valeur={categorie}
        surChoix={(id) => {
          setCategorie(id);
          setCategorieOuverte(false);
        }}
        surRetour={() => setCategorieOuverte(false)}
      />
    );
  }

  if (grilleOuverte) {
    return (
      <EcranGrille
        l={l}
        initial={etatGrille}
        variantes={courant?.variants ?? []}
        libelleBouton={courant ? l.enregistrer : l.valider}
        messageErreur={(e) => messageErreur(l, e)}
        surRetour={() => setGrilleOuverte(false)}
        surValider={async (etat, cases) => {
          if (courant) {
            // D5 — sans clé : des quantités cibles, rejouer ne change rien.
            setCourant(await props.client.fixerGrille(courant.id, { variants: cases }));
          } else if (estSimple(etat)) {
            // Revenue au cas simple : le champ « Quantité » reprend la main.
            setGrille(null);
            setQuantite(saisieDe(etat, contrat.SIZE_ONE, ''));
          } else {
            setGrille(etat);
          }
          setGrilleOuverte(false);
        }}
      />
    );
  }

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
      {courant ? (
        <View style={styles.etat}>
          <PastilleEtat l={l} etat={etatAffiche(courant)} />
          <Text style={styles.gris}>{explicationEtat(l, courant)}</Text>
          {actionsEtat(l, courant).map((a) =>
            a.principal ? (
              <BoutonPrincipal
                key={a.vers}
                libelle={a.libelle}
                libelleAttente={l.enregistrement}
                enCours={envoiEtat}
                actif={a.actif && !envoiEtat}
                surAppui={() => void changerEtat(a.vers)}
              />
            ) : (
              <Pressable
                key={a.vers}
                onPress={() => void changerEtat(a.vers)}
                disabled={envoiEtat}
                accessibilityRole="button"
                style={styles.action}
              >
                <Text style={styles.lienGrilleTexte}>{a.libelle}</Text>
              </Pressable>
            ),
          )}
          {erreurEtat ? <MessageErreur texte={erreurEtat} /> : null}
          {courant.publishWarnings.includes('few_photos') ? (
            <Text style={styles.gris}>{l.peuDePhotos}</Text>
          ) : null}
          <View style={styles.ligne}>
            <Text style={styles.ligneTexte} importantForAccessibility="no">
              {l.achatFiche}
            </Text>
            <Switch
              value={achatFiche}
              onValueChange={setAchatFiche}
              accessibilityLabel={l.achatFiche}
              disabled={envoi}
            />
          </View>
          {achatFiche ? null : <Text style={styles.gris}>{l.achatFicheNon}</Text>}
          <View style={styles.promo}>
            <Text style={styles.titreChamp}>{l.promotion}</Text>
            {courant.promo ? (
              <>
                <Text style={styles.remise}>
                  {l.promoEnCours
                    .replace('{p}', String(courant.promo.percent))
                    .replace('{date}', dateCourte(courant.promo.endsAt, l.mois))}
                </Text>
                <Text style={styles.gris}>
                  {l.prixAvant.replace('{prix}', formaterPrix(courant.promo.originalPriceAriary))}
                </Text>
              </>
            ) : null}
            <Pressable
              onPress={() => {
                setErreurPromo(null);
                setPromoOuverte(true);
              }}
              disabled={envoiPromo}
              accessibilityRole="button"
              style={styles.action}
            >
              <Text style={styles.lienGrilleTexte}>
                {courant.promo ? l.modifierPromo : l.mettreEnPromo}
              </Text>
            </Pressable>
            {courant.promo ? (
              <Pressable
                onPress={() => void appliquerPromo(() => props.client.arreterPromo(courant.id))}
                disabled={envoiPromo}
                accessibilityRole="button"
                style={styles.action}
              >
                <Text style={styles.lienGrilleTexte}>{l.arreterPromo}</Text>
              </Pressable>
            ) : null}
            {erreurPromo && !promoOuverte ? <MessageErreur texte={erreurPromo} /> : null}
          </View>
          {props.surDuplique ? (
            <Pressable
              onPress={() => void dupliquer()}
              disabled={envoiCopie}
              accessibilityRole="button"
              accessibilityHint={l.dupliquerAide}
              style={styles.action}
            >
              <Text style={styles.lienGrilleTexte}>
                {envoiCopie ? l.enregistrement : `⧉ ${l.dupliquer}`}
              </Text>
            </Pressable>
          ) : null}
          {promoOuverte ? (
            <FeuillePromo
              l={l}
              fiche={courant}
              envoi={envoiPromo}
              erreur={erreurPromo}
              surFermeture={() => setPromoOuverte(false)}
              surValider={(saisie) =>
                void appliquerPromo(() => props.client.lancerPromo(courant.id, saisie))
              }
            />
          ) : null}
        </View>
      ) : null}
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
      {courant?.promo ? (
        <View style={styles.bloc}>
          <Text style={styles.titreChamp}>{l.prix}</Text>
          <Text style={styles.ligneTexte}>{formaterPrix(courant.priceAriary)}</Text>
          <Text style={styles.gris}>{l.prixParPromo}</Text>
        </View>
      ) : (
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
      )}
      {existant || grille ? null : (
        <ChampTexte
          label={l.quantite}
          valeur={quantite}
          exemple="1"
          enErreur={lireQuantite(quantite) === null}
          surSaisie={(v) => setQuantite(v.replace(/\D/g, '').slice(0, 4))}
          keyboardType="number-pad"
        />
      )}
      <Pressable
        onPress={() => setGrilleOuverte(true)}
        disabled={envoi}
        accessibilityRole="button"
        accessibilityHint={phraseGrille(l, etatGrille)}
        style={styles.lienGrille}
      >
        <Text style={styles.lienGrilleTexte}>{l.definirGrille} ›</Text>
        <Text style={styles.gris}>{phraseGrille(l, etatGrille)}</Text>
      </Pressable>
      <Pressable
        onPress={() => setCategorieOuverte(true)}
        disabled={envoi}
        accessibilityRole="button"
        accessibilityHint={chemin ?? l.aChoisir}
        style={styles.lienGrille}
      >
        <Text style={styles.lienGrilleTexte}>{l.categorie} ›</Text>
        <Text style={styles.gris}>{chemin ?? l.aChoisir}</Text>
      </Pressable>
      <Libelle texte={l.etatArticle} />
      <SelecteurEtatVetement l={l} valeur={condition} surChoix={setCondition} />
      <SaisieMesures
        l={l}
        categoryId={categorie}
        saisie={saisieMesures}
        lecture={mesures}
        actif={!envoi}
        surSaisie={setSaisieMesures}
      />
      {existant ? null : (
        <ChoixUnivers
          titre={l.univers}
          valeur={univers}
          surChoix={(u: UniversOuvert) => {
            // RE-6 — une catégorie appartient à un univers : changer l'un oublie l'autre.
            if (u !== univers) setCategorie(null);
            setUnivers(u);
          }}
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
  lienGrille: { marginTop: ESPACE.m, minHeight: 56, justifyContent: 'center', gap: 2 },
  lienGrilleTexte: { fontSize: 16, color: PALETTE.texte, fontWeight: '600' },
  etat: { gap: ESPACE.s, marginBottom: ESPACE.s },
  action: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 48,
  },
  ligneTexte: { flex: 1, fontSize: 15, color: PALETTE.texte },
  promo: { gap: 4, marginTop: ESPACE.s },
  // D-22 — la remise est framboise : en rouge, elle se lisait comme une erreur de saisie.
  remise: { fontSize: 15, fontWeight: '700', color: PALETTE.action },
});
