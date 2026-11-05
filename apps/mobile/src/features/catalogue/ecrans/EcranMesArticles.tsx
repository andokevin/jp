/**
 * « Mes articles » — F1.1, design §4
 *
 * Une ligne par article : la vignette « liste » (jamais le détail, C1), le
 * nom, le prix, la quantité et la pastille d'état. Deux actions en tête :
 * « Nouvel article » et « Création express » ; puis le lien « Stock » (F1.6).
 */
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { article, dashboard, Page } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import { messageErreur } from '../erreur.js';
import { formaterPrix } from '../formulaire.js';
import type { Charge } from '../hooks/useCatalogue.js';
import { useHorsLigne } from '../hooks/useHorsLigne.js';
import { CarteVentes } from '../composants/CarteVentes.js';
import { PastilleEtat } from '../composants/PastilleEtat.js';
import { etatAffiche } from '../etat-vue.js';
import type { LibellesArticle } from '../libelles.js';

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
  readonly frais?: { readonly libelle: string; readonly surAppui: () => void };
  /** V2-4a — l'entrée « Mes directs » (libellé du domaine direct). */
  readonly directs?: { readonly libelle: string; readonly surAppui: () => void };
  /** V2-3 (F7.15) — l'entrée « Mes abonnées » (libellé du domaine abonnements). */
  readonly abonnees?: { readonly libelle: string; readonly surAppui: () => void };
  /** F3.9 — l'entrée « Commandes reçues » (libellé du domaine commande). */
  readonly commandes?: { readonly libelle: string; readonly surAppui: () => void };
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
      {props.vitrine ? (
        <View style={styles.vitrine}>
          {[
            { libelle: l.voirVitrine, surAppui: props.vitrine.surVoir },
            { libelle: l.partagerLien, surAppui: props.vitrine.surPartager },
            { libelle: l.presentation, surAppui: props.vitrine.surPresentation },
            { libelle: l.delai, surAppui: props.vitrine.surDelai },
            { libelle: l.argent, surAppui: props.vitrine.surArgent },
          ].map((b) => (
            <Pressable
              key={b.libelle}
              onPress={b.surAppui}
              accessibilityRole="button"
              style={styles.vitrineBouton}
            >
              <Text style={styles.vitrineTexte} numberOfLines={2}>
                {b.libelle}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <BoutonPrincipal
        libelle={l.nouvel}
        libelleAttente={l.nouvel}
        enCours={false}
        actif
        surAppui={props.surNouvel}
      />
      <Pressable onPress={props.surExpress} accessibilityRole="button" style={styles.secondaire}>
        <Text style={styles.secondaireTexte}>⚡ {l.express}</Text>
      </Pressable>
      {props.surLot ? (
        <Pressable onPress={props.surLot} accessibilityRole="button" style={styles.secondaire}>
          <Text style={styles.secondaireTexte}>▦ {l.lot}</Text>
        </Pressable>
      ) : null}
      <Pressable onPress={props.surStock} accessibilityRole="link" style={styles.secondaire}>
        <Text style={styles.secondaireTexte}>{l.stock} ›</Text>
      </Pressable>
      {props.commandes ? (
        <Pressable
          onPress={props.commandes.surAppui}
          accessibilityRole="link"
          style={styles.secondaire}
        >
          <Text style={styles.secondaireTexte}>{props.commandes.libelle} ›</Text>
        </Pressable>
      ) : null}
      {props.directs ? (
        <Pressable
          onPress={props.directs.surAppui}
          accessibilityRole="link"
          style={styles.secondaire}
        >
          <Text style={styles.secondaireTexte}>● {props.directs.libelle} ›</Text>
        </Pressable>
      ) : null}
      {props.abonnees ? (
        <Pressable
          onPress={props.abonnees.surAppui}
          accessibilityRole="link"
          style={styles.secondaire}
        >
          <Text style={styles.secondaireTexte}>{props.abonnees.libelle} ›</Text>
        </Pressable>
      ) : null}
      {props.frais ? (
        <Pressable
          onPress={props.frais.surAppui}
          accessibilityRole="link"
          style={styles.secondaire}
        >
          <Text style={styles.secondaireTexte}>{props.frais.libelle} ›</Text>
        </Pressable>
      ) : null}
      {liste.etat === 'chargement' ? <Text style={styles.gris}>{l.chargement}</Text> : null}
      {liste.etat === 'erreur' ? (
        <View>
          <MessageErreur texte={messageErreur(l, liste.erreur)} />
          <Pressable
            onPress={props.surRecharger}
            accessibilityRole="button"
            style={styles.secondaire}
          >
            <Text style={styles.secondaireTexte}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : null}
      {liste.etat === 'pret' && liste.donnee.elements.length === 0 ? (
        <Text style={styles.gris}>{l.aucunArticle}</Text>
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
  vitrine: { flexDirection: 'row', gap: ESPACE.s, marginBottom: ESPACE.s },
  vitrineBouton: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: ESPACE.s,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  vitrineTexte: { fontSize: 14, fontWeight: '600', color: PALETTE.texte, textAlign: 'center' },
  secondaire: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  secondaireTexte: { fontSize: 16, fontWeight: '600', color: PALETTE.texte },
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
  remise: { color: PALETTE.danger, fontWeight: '700' },
});
