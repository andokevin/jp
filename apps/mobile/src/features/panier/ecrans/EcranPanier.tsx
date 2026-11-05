/**
 * F3.1 / F3.2 — « Mon panier » (spec §6). De haut en bas : l'adresse des
 * frais, les lignes expirées à reprendre, une carte par boutique, puis le
 * récapitulatif (sous-total, livraison, total) et le nombre de paiements à
 * confirmer (DP-11). Le bouton « Payer » n'apparaît que lorsqu'un
 * `surPayer` est fourni (F3.7) ; le motif d'un total incomplet, toujours.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { address } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

import { BoutonPrincipal } from '../../../composants/champs.js';
import { EtatErreur, EtatVide } from '../../../composants/etats.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import type { LibellesAchat } from '../../achat/index.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import { GroupeVendeur } from '../composants/GroupeVendeur.js';
import type { UsePanier } from '../hooks/usePanier.js';
import type { LibellesPanier } from '../libelles.js';
import {
  montant,
  motifBlocage,
  nomAdresse,
  texteConfirmations,
  type LigneExpiree,
} from '../panier-vue.js';

export interface AdressesPanier {
  /** `null` : carnet pas encore lu ou illisible — le panier s'affiche sans frais. */
  readonly items: readonly address.Address[] | null;
  readonly choisie: address.Address | null;
  readonly surChoisir: (id: string) => void;
  readonly surAjouter: () => void;
}

export function EcranPanier(props: {
  readonly l: LibellesPanier;
  readonly la: LibellesAchat;
  readonly panier: UsePanier;
  readonly adresses: AdressesPanier;
  /** Absent dans un onglet : on n'en revient pas, on en change. */
  readonly surRetour?: () => void;
  readonly surArticle: (articleId: string) => void;
  readonly surReprendre: (e: LigneExpiree) => void;
  readonly surPayer?: () => void;
  /** F3.7 — commander une boutique (une commande par boutique, DP-11). */
  readonly surCommander?: (shopId: string) => Promise<void>;
  /** Revue UX V2 — le panier vide mène à la découverte. */
  readonly surDecouvrir?: () => void;
  /** Revue UX V2 — la langue du badge « Boutique vérifiée » partagé. */
  readonly langue?: ScreenLanguage;
}) {
  const { l, panier } = props;
  const e = panier.etat;
  const titre =
    e.etat === 'pret' && e.panier.lineCount > 0
      ? l.titreCompte.replace('{n}', String(e.panier.lineCount))
      : l.titre;
  const motif = e.etat === 'pret' ? motifBlocage(e.panier) : null;
  return (
    <PageVerification
      titre={titre}
      horsLigne={e.etat === 'horsLigne'}
      texteHorsLigne={l.horsLigne}
      {...(props.surRetour ? { surRetour: props.surRetour } : {})}
      {...(props.surPayer && e.etat === 'pret' && e.panier.totalAriary !== null && motif === null
        ? {
            pied: (
              <BoutonPrincipal
                libelle={l.payer.replace('{montant}', montant(e.panier.totalAriary))}
                libelleAttente={l.payer.replace('{montant}', montant(e.panier.totalAriary))}
                enCours={false}
                actif
                surAppui={props.surPayer}
              />
            ),
          }
        : {})}
    >
      {panier.expirees.map((x) => (
        <View key={x.reservationId} style={styles.expiree} accessibilityLiveRegion="polite">
          <Text style={styles.texte}>{l.expiree.replace('{article}', x.nom)}</Text>
          <View style={styles.rangee}>
            <Pressable
              onPress={() => {
                panier.oublierExpiree(x.reservationId);
                props.surReprendre(x);
              }}
              accessibilityRole="button"
              style={styles.cible}
            >
              <Text style={styles.lien}>{l.reprendre}</Text>
            </Pressable>
            <Pressable
              onPress={() => panier.oublierExpiree(x.reservationId)}
              accessibilityRole="button"
              accessibilityLabel={l.masquer}
              style={styles.cible}
            >
              <Text style={styles.gris}>✕</Text>
            </Pressable>
          </View>
        </View>
      ))}
      {e.etat === 'chargement' ? (
        <View accessibilityLabel={l.titre} accessibilityState={{ busy: true }}>
          <View style={styles.fantome} />
          <View style={styles.fantome} />
        </View>
      ) : e.etat === 'erreur' || e.etat === 'horsLigne' ? (
        <EtatErreur
          texte={e.etat === 'erreur' ? l.erreur : l.horsLigne}
          horsLigne={e.etat === 'horsLigne'}
          reessayer={l.reessayer}
          surReessayer={panier.reessayer}
        />
      ) : e.panier.groups.length === 0 ? (
        <EtatVide
          titre={l.vide}
          {...(props.surDecouvrir
            ? { action: { libelle: l.decouvrir, surAppui: props.surDecouvrir } }
            : {})}
        />
      ) : (
        <>
          <ChoixAdresse l={l} adresses={props.adresses} />
          {e.panier.groups.map((g) => (
            <GroupeVendeur
              key={g.shop.id}
              l={l}
              la={props.la}
              groupe={g}
              recuMs={e.recuMs}
              surRetirer={panier.retirer}
              surArticle={props.surArticle}
              {...(props.langue ? { langue: props.langue } : {})}
              {...(props.surCommander
                ? { surCommander: () => props.surCommander!(g.shop.id) }
                : {})}
            />
          ))}
          <View style={styles.recap}>
            <Rangee texte={l.sousTotal} valeur={`${montant(e.panier.subtotalAriary)} Ar`} />
            <Rangee
              texte={l.livraison}
              valeur={
                e.panier.deliveryAriary === null
                  ? l.aChoisir
                  : `${montant(e.panier.deliveryAriary)} Ar`
              }
            />
            <View style={styles.rangee}>
              <Text style={styles.total}>{l.total}</Text>
              <Text style={styles.total}>
                {e.panier.totalAriary === null ? '—' : `${montant(e.panier.totalAriary)} Ar`}
              </Text>
            </View>
            {texteConfirmations(e.panier.payments, l) ? (
              <Text style={styles.gris}>{texteConfirmations(e.panier.payments, l)}</Text>
            ) : null}
            {motif === 'sansAdresse' || motif === 'nonLivrable' ? (
              <Text style={styles.alerte} accessibilityRole="alert">
                {motif === 'sansAdresse' ? l.motifSansAdresse : l.motifNonLivrable}
              </Text>
            ) : null}
          </View>
        </>
      )}
    </PageVerification>
  );
}

/** L'adresse des frais : la choisie, « Changer » déplie le carnet ; sans adresse, en ajouter une. */
function ChoixAdresse(props: { readonly l: LibellesPanier; readonly adresses: AdressesPanier }) {
  const { l, adresses: a } = props;
  const [ouvert, setOuvert] = useState(false);
  if (a.items === null) return null;
  if (a.items.length === 0 || !a.choisie) {
    return (
      <View style={styles.adresse}>
        <Text style={styles.gris}>{l.choisirAdresse}</Text>
        <Pressable onPress={a.surAjouter} accessibilityRole="button" style={styles.cible}>
          <Text style={styles.lien}>+ {l.ajouterAdresse}</Text>
        </Pressable>
      </View>
    );
  }
  const choisie = a.choisie;
  return (
    <View style={styles.adresse}>
      <View style={styles.rangee}>
        <View style={styles.flexible}>
          <Text style={styles.gris}>{l.livrerA}</Text>
          <Text style={styles.fort}>{nomAdresse(choisie, l)}</Text>
        </View>
        {a.items.length > 1 ? (
          <Pressable
            onPress={() => setOuvert((o) => !o)}
            accessibilityRole="button"
            accessibilityState={{ expanded: ouvert }}
            style={styles.cible}
          >
            <Text style={styles.lien}>{l.changer}</Text>
          </Pressable>
        ) : null}
      </View>
      {ouvert ? (
        <View accessibilityRole="radiogroup">
          {a.items.map((x) => (
            <Pressable
              key={x.id}
              onPress={() => {
                a.surChoisir(x.id);
                setOuvert(false);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: x.id === choisie.id }}
              style={styles.cible}
            >
              <Text style={x.id === choisie.id ? styles.fort : styles.texte}>
                {x.id === choisie.id ? '● ' : '○ '}
                {nomAdresse(x, l)}
              </Text>
            </Pressable>
          ))}
          <Pressable onPress={a.surAjouter} accessibilityRole="button" style={styles.cible}>
            <Text style={styles.lien}>+ {l.ajouterAdresse}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function Rangee(props: { readonly texte: string; readonly valeur: string }) {
  return (
    <View style={styles.rangee}>
      <Text style={styles.texte}>{props.texte}</Text>
      <Text style={styles.texte}>{props.valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fantome: {
    height: 140,
    marginBottom: 16,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  adresse: {
    marginBottom: 16,
    padding: 12,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  expiree: {
    marginBottom: 12,
    padding: 12,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondDanger,
  },
  recap: { gap: 8, paddingVertical: 8 },
  rangee: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  flexible: { flex: 1 },
  texte: { fontSize: 15, color: PALETTE.texte },
  fort: { fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  total: { fontSize: 20, fontWeight: '700', color: PALETTE.texte },
  gris: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
  alerte: { fontSize: 14, lineHeight: 20, color: PALETTE.danger },
  cible: { minHeight: 48, justifyContent: 'center' },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
});
