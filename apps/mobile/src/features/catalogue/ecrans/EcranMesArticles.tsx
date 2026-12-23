/**
 * « Mes articles » — F1.1, design §4
 *
 * Une ligne par article : la vignette « liste » (jamais le détail, C1), le
 * nom, le prix, la quantité et la pastille d'état.
 *
 * Revue UX V2 — de haut en bas : « Mes ventes », les trois façons de créer
 * (« Nouvel article » plein, « Création express » et « Créer en lot » en
 * contour, côte à côte), puis deux groupes de raccourcis — **Gérer** (ce qui
 * arrive : commandes, directs, stock, abonnées, argent) et **Ma vitrine** (ce
 * que voient les clientes) —, enfin la liste. Avant, dix liens empilés, cinq
 * boutons sur une rangée de 360 dp qui coupaient les mots malgaches, et trois
 * styles de bouton pour la même chose *(heuristiques 4 et 8)*. Rien n'est
 * retiré : tout est rangé.
 */
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { article, dashboard, Page } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonPrincipal } from '../../../composants/champs.js';
import {
  BoutonSecondaire,
  EtatChargement,
  EtatErreur,
  EtatVide,
} from '../../../composants/etats.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import { estHorsLigne, messageErreur } from '../erreur.js';
import { formaterPrix } from '../formulaire.js';
import type { Charge } from '../hooks/useCatalogue.js';
import { useHorsLigne } from '../hooks/useHorsLigne.js';
import { CarteVentes } from '../composants/CarteVentes.js';
import { Libelle } from '../composants/controles.js';
import { PastilleEtat } from '../composants/PastilleEtat.js';
import { etatAffiche } from '../etat-vue.js';
import type { LibellesArticle } from '../libelles.js';

type Entree = { readonly libelle: string; readonly surAppui: () => void };

export function EcranMesArticles(props: {
  readonly l: LibellesArticle;
  readonly titre: string;
  readonly liste: Charge<Page<article.ArticleListItem>>;
  readonly surRecharger: () => void;
  readonly surNouvel: () => void;
  readonly surExpress: () => void;
  /** V2-2 (F1.3) — « Créer en lot ». */
  readonly surLot?: () => void;
  /** F1.6 — l'écran « Stock ». */
  readonly surStock: () => void;
  /** F3.5 — l'entrée « Frais de livraison » (libellé du domaine livraison). */
  readonly frais?: Entree;
  /** V2-4a — l'entrée « Mes directs » (libellé du domaine direct). */
  readonly directs?: Entree;
  /** V2-3 (F7.15) — l'entrée « Mes abonnées » (libellé du domaine abonnements). */
  readonly abonnees?: Entree;
  /** V2-6 (F1.20) — l'entrée « Questions des clientes ». */
  readonly questions?: Entree;
  /** V2-10 (F7.22) — l'entrée « Promotions ». */
  readonly promotions?: Entree;
  /** V2-11 (F7.5) — l'entrée « Mes clientes ». */
  readonly clientes?: Entree;
  /** F3.9 — l'entrée « Commandes reçues » (libellé du domaine commande). */
  readonly commandes?: Entree;
  readonly surOuvrir: (id: string) => void;
  readonly surRetour: () => void;
  /** F1.19 (RC-4) — « Mes ventes ». */
  readonly ventes?: Charge<dashboard.TableauDeBord>;
  /** F1.11 (RV-9) — « Voir ma vitrine », « Partager le lien », « Présentation ». */
  readonly vitrine?: {
    readonly surVoir: () => void;
    readonly surPartager: () => void;
    readonly surPresentation: () => void;
    /** F5.9 — le délai d'expédition annoncé. */
    readonly surDelai: () => void;
    /** Lot MVP 6 — ce que JP doit à la boutique. */
    readonly surArgent: () => void;
  };
}) {
  const { l, liste } = props;
  const horsLigne = useHorsLigne();
  const gerer: readonly Raccourci[] = [
    ...(props.commandes ? [props.commandes] : []),
    ...(props.directs ? [props.directs] : []),
    { libelle: l.stock, surAppui: props.surStock },
    ...(props.abonnees ? [props.abonnees] : []),
    ...(props.questions ? [props.questions] : []),
    ...(props.promotions ? [props.promotions] : []),
    ...(props.clientes ? [props.clientes] : []),
    ...(props.vitrine ? [{ libelle: l.argent, surAppui: props.vitrine.surArgent }] : []),
  ];
  const vitrine: readonly Raccourci[] = [
    ...(props.vitrine
      ? [
          { libelle: l.voirVitrine, surAppui: props.vitrine.surVoir },
          { libelle: l.partagerLien, surAppui: props.vitrine.surPartager, surPlace: true },
          { libelle: l.presentation, surAppui: props.vitrine.surPresentation },
          { libelle: l.delai, surAppui: props.vitrine.surDelai },
        ]
      : []),
    ...(props.frais ? [props.frais] : []),
  ];
  return (
    <PageVerification
      titre={props.titre}
      horsLigne={horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {props.ventes ? (
        <CarteVentes l={l} ventes={props.ventes} surReessayer={props.surRecharger} />
      ) : null}
      <View style={styles.creer}>
        <BoutonPrincipal
          libelle={l.nouvel}
          libelleAttente={l.nouvel}
          enCours={false}
          actif
          surAppui={props.surNouvel}
        />
        <View style={styles.rangee}>
          <View style={styles.moitie}>
            {/* Le pictogramme se voit ; le lecteur d'écran lit le seul libellé. */}
            <BoutonSecondaire
              libelle={`⚡ ${l.express}`}
              accessibilityLabel={l.express}
              ton="neutre"
              surAppui={props.surExpress}
            />
          </View>
          {props.surLot ? (
            <View style={styles.moitie}>
              <BoutonSecondaire
                libelle={`▦ ${l.lot}`}
                accessibilityLabel={l.lot}
                ton="neutre"
                surAppui={props.surLot}
              />
            </View>
          ) : null}
        </View>
      </View>

      <Libelle texte={l.sectionGerer} />
      <GrilleRaccourcis raccourcis={gerer} />
      {vitrine.length > 0 ? (
        <>
          <Libelle texte={l.sectionVitrine} />
          <GrilleRaccourcis raccourcis={vitrine} />
        </>
      ) : null}

      <Libelle texte={l.mesArticles} />
      {liste.etat === 'chargement' ? <EtatChargement texte={l.chargement} /> : null}
      {liste.etat === 'erreur' ? (
        <EtatErreur
          texte={messageErreur(l, liste.erreur)}
          horsLigne={estHorsLigne(liste.erreur)}
          reessayer={l.reessayer}
          surReessayer={props.surRecharger}
        />
      ) : null}
      {liste.etat === 'pret' && liste.donnee.elements.length === 0 ? (
        <EtatVide titre={l.aucunArticle} aide={l.aucunArticleAide} />
      ) : null}
      {liste.etat === 'pret' ? (
        <FlatList
          scrollEnabled={false}
          data={liste.donnee.elements}
          keyExtractor={(a) => a.id}
          renderItem={({ item }) => (
            <Ligne l={l} article={item} surAppui={() => props.surOuvrir(item.id)} />
          )}
        />
      ) : null}
    </PageVerification>
  );
}

interface Raccourci extends Entree {
  /** Une action sur place (partager), pas un écran qui s'ouvre : ni chevron ni rôle de lien. */
  readonly surPlace?: boolean;
}

/**
 * Deux colonnes de cases de même taille. Un libellé malgache de deux lignes
 * (« Faharetan’ny fandefasana ») y tient ; sur une rangée de cinq, il était
 * coupé au milieu du mot.
 */
function GrilleRaccourcis({ raccourcis }: { readonly raccourcis: readonly Raccourci[] }) {
  return (
    <View style={styles.grille}>
      {raccourcis.map((r) => (
        <Pressable
          key={r.libelle}
          onPress={r.surAppui}
          accessibilityRole={r.surPlace ? 'button' : 'link'}
          accessibilityLabel={r.libelle}
          style={({ pressed }) => [styles.case, pressed && styles.caseAppuyee]}
        >
          <Text style={styles.caseTexte} numberOfLines={2}>
            {r.libelle}
          </Text>
          {r.surPlace ? null : (
            <Text style={styles.chevron} importantForAccessibility="no">
              ›
            </Text>
          )}
        </Pressable>
      ))}
    </View>
  );
}

function Ligne({
  l,
  article: a,
  surAppui,
}: {
  readonly l: LibellesArticle;
  readonly article: article.ArticleListItem;
  readonly surAppui: () => void;
}) {
  return (
    <Pressable onPress={surAppui} accessibilityRole="button" style={styles.ligne}>
      {a.photo ? (
        <Image source={{ uri: a.photo }} style={styles.vignette} accessibilityIgnoresInvertColors />
      ) : (
        <View style={[styles.vignette, styles.vignetteVide]} />
      )}
      <View style={styles.textes}>
        <Text style={styles.nom} numberOfLines={1}>
          {a.name}
        </Text>
        <Text style={styles.gris}>
          {formaterPrix(a.priceAriary)}
          {a.promo ? <Text style={styles.remise}> −{a.promo.percent} %</Text> : null} ·{' '}
          {l.enStock(a.stock)}
        </Text>
      </View>
      <PastilleEtat l={l} etat={etatAffiche(a)} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  creer: { gap: ESPACE.s, marginTop: ESPACE.s },
  rangee: { flexDirection: 'row', gap: ESPACE.s },
  moitie: { flex: 1 },
  grille: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: ESPACE.s,
  },
  case: {
    width: '48.5%',
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.xs,
    paddingHorizontal: ESPACE.s + 4,
    paddingVertical: ESPACE.s,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    backgroundColor: PALETTE.fond,
  },
  caseAppuyee: { backgroundColor: PALETTE.fondBandeau },
  caseTexte: { flex: 1, fontSize: 15, lineHeight: 20, fontWeight: '600', color: PALETTE.texte },
  chevron: { fontSize: 20, color: PALETTE.texteSecondaire },
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  ligne: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.m,
    paddingVertical: ESPACE.s,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.bordure,
  },
  vignette: { width: 56, height: 56, borderRadius: RAYONS.case / 2 },
  vignetteVide: { backgroundColor: PALETTE.fondBandeau },
  textes: { flex: 1, gap: 2 },
  nom: { fontSize: 16, fontWeight: '600', color: PALETTE.texte },
  // D-22 — l'étiquette de promotion est framboise (action), jamais le rouge d'alerte.
  remise: { color: PALETTE.action, fontWeight: '700' },
});
