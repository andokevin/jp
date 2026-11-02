/**
 * F3.7 — « Ma commande » (spec §6) : le numéro en très grand, à dire au
 * téléphone ou au relais ; le statut ; la phrase honnête sur la boutique
 * (R-E1, RB12) ; les lignes et les montants figés.
 *
 * F4.1 — le bloc « paiement » sous le total : le bouton (payer, reprendre,
 * payer à nouveau), la phrase de l'étape, le refus du serveur.
 *
 * F3.8 — « Annuler la commande » : un lien discret, puis un panneau qui dit
 * la conséquence AVANT l'appui (RB7), les motifs (facultatifs), un bouton
 * rouge et « Garder ma commande ».
 *
 * F5.2 — la frise « Suivi » (la même des deux côtés) et le geste de
 * livraison : l'étape suivante pour la boutique, « J'ai reçu mon colis » pour
 * l'acheteuse.
 */
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { order } from '@jp/contracts';

import { BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import { montant, texteAnnonce, texteFrais, texteLigne } from '../commande-vue.js';
import type { UseCommande } from '../hooks/useCommande.js';
import type { EtapeFrise } from '../frise-vue.js';
import type { LibellesCommande } from '../libelles.js';
import { FeuilleMvola } from '../composants/FeuilleMvola.js';

/** F4.1 — ce que la route a calculé pour le bloc de paiement. */
export interface BlocPaiement {
  readonly bouton: string | null;
  readonly phrase: string;
  readonly enCours: boolean;
  readonly erreur: string | null;
  readonly surPayer: () => void;
  /** Lot P — « Payer avec MVola dans l'application » (C4M), sous le bouton Papi. */
  readonly mvola?: {
    readonly libelle: string;
    readonly ouverte: boolean;
    readonly erreur: string | null;
    readonly surOuvrir: () => void;
    readonly surFermer: () => void;
    readonly surEnvoyer: (numero: string) => void;
  } | null;
}

/**
 * F3.8 / F3.9 — le panneau d'annulation, calculé par la route : l'acheteuse
 * (motif facultatif) et la boutique (motif obligatoire, texte pour « Autre »,
 * avertissement) partagent le même panneau.
 */
export interface BlocAnnulation {
  readonly proposee: boolean;
  readonly ouverte: boolean;
  readonly enCours: boolean;
  readonly erreur: string | null;
  readonly lienLibelle: string;
  readonly titre: string;
  readonly consequence: string;
  readonly avertissement: string | null;
  readonly motifTitre: string;
  readonly motifs: readonly { readonly code: string; readonly libelle: string }[];
  readonly motif: string | null;
  readonly note: {
    readonly libelle: string;
    readonly valeur: string;
    readonly surSaisie: (s: string) => void;
  } | null;
  readonly confirmerLibelle: string;
  readonly confirmerActif: boolean;
  readonly garderLibelle: string;
  readonly phraseAnnulee: string | null;
  readonly ouvrir: () => void;
  readonly fermer: () => void;
  readonly choisir: (code: string) => void;
  readonly confirmer: () => void;
}

/** F5.2 — le geste de livraison, calculé par la route. */
export interface BlocLivraison {
  readonly bouton: string;
  readonly avertissement: string | null;
  readonly moyenTitre: string | null;
  readonly moyens: readonly { readonly code: string; readonly libelle: string }[];
  readonly moyen: string | null;
  readonly choisirMoyen: (code: string) => void;
  readonly enCours: boolean;
  readonly erreur: string | null;
  readonly surAppui: () => void;
}

export function EcranCommande(props: {
  readonly l: LibellesCommande;
  readonly commande: UseCommande;
  readonly surRetour: () => void;
  readonly paiement?: BlocPaiement | null;
  readonly annulation?: BlocAnnulation | null;
  /** F3.9 — vue par la boutique : ni la phrase sur elle-même, ni le titre acheteuse. */
  readonly pourBoutique?: boolean;
  readonly frise?: readonly EtapeFrise[];
  readonly livraison?: BlocLivraison | null;
  /** F5.1 — le lien vers le bordereau (boutique). */
  readonly bordereau?: { readonly libelle: string; readonly surAppui: () => void } | null;
  /** F5.11 — le lien vers le fil de remise (les deux côtés, dès le paiement). */
  readonly remise?: { readonly libelle: string; readonly surAppui: () => void } | null;
  /** F6.3 — « Il y a un problème », ou le suivi du signalement. */
  readonly signalement?: { readonly libelle: string; readonly surAppui: () => void } | null;
  /** F6.1 — « Donner mon avis » (`surAppui`), ou l'avis donné (`null` : texte seul). */
  readonly avis?: { readonly libelle: string; readonly surAppui: (() => void) | null } | null;
}) {
  const { l } = props;
  const e = props.commande.etat;
  return (
    <PageVerification
      titre={l.titre}
      horsLigne={e.etat === 'horsLigne'}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {e.etat === 'chargement' ? (
        <View style={styles.fantome} accessibilityState={{ busy: true }} />
      ) : e.etat === 'erreur' || e.etat === 'horsLigne' ? (
        <View>
          {e.etat === 'erreur' ? <MessageErreur texte={l.erreur} /> : null}
          <Pressable
            onPress={props.commande.reessayer}
            accessibilityRole="button"
            style={styles.cible}
          >
            <Text style={styles.lien}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : (
        <Detail
          frise={props.frise ?? []}
          livraison={props.livraison ?? null}
          bordereau={props.bordereau ?? null}
          remise={props.remise ?? null}
          signalement={props.signalement ?? null}
          avis={props.avis ?? null}
          pourBoutique={props.pourBoutique ?? false}
          l={l}
          c={e.donnee}
          paiement={props.paiement ?? null}
          annulation={props.annulation ?? null}
        />
      )}
    </PageVerification>
  );
}

function Detail({
  l,
  c,
  paiement,
  annulation,
  pourBoutique,
  frise,
  livraison,
  bordereau,
  remise,
  signalement,
  avis,
}: {
  readonly bordereau: { readonly libelle: string; readonly surAppui: () => void } | null;
  readonly remise: { readonly libelle: string; readonly surAppui: () => void } | null;
  readonly signalement: { readonly libelle: string; readonly surAppui: () => void } | null;
  readonly avis: { readonly libelle: string; readonly surAppui: (() => void) | null } | null;
  readonly frise: readonly EtapeFrise[];
  readonly livraison: BlocLivraison | null;
  readonly pourBoutique: boolean;
  readonly l: LibellesCommande;
  readonly c: order.Order;
  readonly paiement: BlocPaiement | null;
  readonly annulation: BlocAnnulation | null;
}) {
  const numero = order.formatNumero(c.number);
  return (
    <View style={styles.colonne}>
      <View style={styles.entete}>
        <Text style={styles.petit}>{l.numero}</Text>
        <Text
          style={styles.numero}
          selectable
          accessibilityLabel={l.numeroLibelle.replace('{numero}', c.number)}
        >
          {numero}
        </Text>
        <Text style={styles.statut}>{l.statuts[c.status]}</Text>
        <Text style={styles.petit}>{l.appuiLong}</Text>
      </View>
      <View style={styles.carte}>
        <Text style={styles.fort}>{c.shop.nom}</Text>
        {c.shop.verifiee && !pourBoutique ? <Text style={styles.petit}>✓ {l.verifiee}</Text> : null}
        {c.lines.map((x) => (
          <View key={x.id} style={styles.ligne}>
            {x.thumbUrl ? (
              <Image source={{ uri: x.thumbUrl }} style={styles.vignette} />
            ) : (
              <View style={[styles.vignette, styles.sansImage]} />
            )}
            <Text style={[styles.texte, styles.flexible]}>{texteLigne(x)}</Text>
            <Text style={styles.texte}>{montant(x.lineTotalAriary)}</Text>
          </View>
        ))}
      </View>
      <View style={styles.colonne}>
        <Rangee texte={l.sousTotal} valeur={montant(c.subtotalAriary)} />
        <Rangee texte={l.livraison} valeur={texteFrais(c.shippingFeeAriary, l)} />
        <View style={styles.rangee}>
          <Text style={styles.total}>{l.total}</Text>
          <Text style={styles.total}>{montant(c.totalAriary)}</Text>
        </View>
        {texteAnnonce(c, l) ? <Text style={styles.petitGauche}>{texteAnnonce(c, l)}</Text> : null}
      </View>
      {frise.length > 0 ? <Frise l={l} etapes={frise} /> : null}
      {avis ? (
        avis.surAppui ? (
          <Pressable onPress={avis.surAppui} accessibilityRole="link" style={styles.cible}>
            <Text style={styles.lien}>{avis.libelle} ›</Text>
          </Pressable>
        ) : (
          <Text style={styles.petitGauche}>{avis.libelle}</Text>
        )
      ) : null}
      {[remise, bordereau, signalement].map((lien) =>
        lien ? (
          <Pressable
            key={lien.libelle}
            onPress={lien.surAppui}
            accessibilityRole="link"
            style={styles.cible}
          >
            <Text style={styles.lien}>{lien.libelle} ›</Text>
          </Pressable>
        ) : null,
      )}
      {livraison ? (
        <View style={styles.colonne} accessibilityLiveRegion="polite">
          {livraison.avertissement ? (
            <Text style={styles.petitGauche}>{livraison.avertissement}</Text>
          ) : null}
          {livraison.moyenTitre ? (
            <>
              <Text style={styles.petitGauche}>{livraison.moyenTitre}</Text>
              <View style={styles.puces} accessibilityRole="radiogroup">
                {livraison.moyens.map((m) => {
                  const choisi = livraison.moyen === m.code;
                  return (
                    <Pressable
                      key={m.code}
                      onPress={() => livraison.choisirMoyen(m.code)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: choisi }}
                      style={[styles.puce, choisi && styles.puceAction]}
                    >
                      <Text style={[styles.puceTexte, choisi && styles.puceTexteAction]}>
                        {m.libelle}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
          <BoutonPrincipal
            libelle={livraison.bouton}
            libelleAttente={l.envoi}
            enCours={livraison.enCours}
            actif={!livraison.enCours}
            surAppui={livraison.surAppui}
          />
          {livraison.erreur ? <MessageErreur texte={livraison.erreur} /> : null}
        </View>
      ) : null}
      {paiement ? (
        <View style={styles.colonne} accessibilityLiveRegion="polite">
          {paiement.bouton ? (
            <BoutonPrincipal
              libelle={paiement.bouton}
              libelleAttente={l.envoi}
              enCours={paiement.enCours}
              actif={!paiement.enCours}
              surAppui={paiement.surPayer}
            />
          ) : null}
          {paiement.mvola ? (
            <Pressable
              onPress={paiement.mvola.surOuvrir}
              disabled={paiement.enCours}
              accessibilityRole="button"
              style={styles.boutonSecondaire}
            >
              <Text style={styles.boutonSecondaireTexte}>{paiement.mvola.libelle}</Text>
            </Pressable>
          ) : null}
          <Text style={styles.petit}>{paiement.phrase}</Text>
          {paiement.erreur && !paiement.mvola?.ouverte ? (
            <MessageErreur texte={paiement.erreur} />
          ) : null}
          {paiement.mvola?.ouverte ? (
            <FeuilleMvola
              l={l}
              enCours={paiement.enCours}
              erreur={paiement.mvola.erreur}
              surFermeture={paiement.mvola.surFermer}
              surEnvoyer={paiement.mvola.surEnvoyer}
            />
          ) : null}
        </View>
      ) : c.status === 'awaiting_payment' ? (
        <Text style={styles.petit}>{l.paiementBientot}</Text>
      ) : null}
      {annulation?.phraseAnnulee ? (
        <Text style={styles.petit}>{annulation.phraseAnnulee}</Text>
      ) : null}
      {annulation?.proposee && !annulation.ouverte ? (
        <Pressable onPress={annulation.ouvrir} accessibilityRole="button" style={styles.cible}>
          <Text style={styles.lienDanger}>{annulation.lienLibelle}</Text>
        </Pressable>
      ) : null}
      {annulation?.proposee && annulation.ouverte ? (
        <View style={styles.panneau} accessibilityLiveRegion="polite">
          <Text style={styles.fort} accessibilityRole="header">
            {annulation.titre}
          </Text>
          {annulation.avertissement ? (
            <Text style={styles.avertissement}>{annulation.avertissement}</Text>
          ) : null}
          <Text style={styles.texte}>{annulation.consequence}</Text>
          <Text style={styles.petitGauche}>{annulation.motifTitre}</Text>
          <View style={styles.puces} accessibilityRole="radiogroup">
            {annulation.motifs.map((m) => {
              const choisi = annulation.motif === m.code;
              return (
                <Pressable
                  key={m.code}
                  onPress={() => annulation.choisir(m.code)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: choisi }}
                  style={[styles.puce, choisi && styles.puceChoisie]}
                >
                  <Text style={[styles.puceTexte, choisi && styles.puceTexteChoisie]}>
                    {m.libelle}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {annulation.note ? (
            <ChampTexte
              label={annulation.note.libelle}
              valeur={annulation.note.valeur}
              exemple=""
              enErreur={false}
              surSaisie={annulation.note.surSaisie}
              maxLength={200}
            />
          ) : null}
          <Pressable
            onPress={annulation.confirmer}
            disabled={annulation.enCours || !annulation.confirmerActif}
            accessibilityRole="button"
            accessibilityState={{
              disabled: annulation.enCours || !annulation.confirmerActif,
              busy: annulation.enCours,
            }}
            style={[
              styles.boutonDanger,
              (annulation.enCours || !annulation.confirmerActif) && styles.eteint,
            ]}
          >
            <Text style={styles.boutonDangerTexte}>
              {annulation.enCours ? l.envoi : annulation.confirmerLibelle}
            </Text>
          </Pressable>
          {annulation.erreur ? <MessageErreur texte={annulation.erreur} /> : null}
          <Pressable onPress={annulation.fermer} accessibilityRole="button" style={styles.cible}>
            <Text style={styles.lien}>{annulation.garderLibelle}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** F5.2 — la frise verticale : faites (point plein), courante (point accent), à venir (gris). */
function Frise(props: { readonly l: LibellesCommande; readonly etapes: readonly EtapeFrise[] }) {
  return (
    <View style={styles.carte} accessibilityRole="list">
      <Text style={styles.fort} accessibilityRole="header">
        {props.l.suivi}
      </Text>
      {props.etapes.map((e) => (
        <View key={e.statut} style={styles.etape} accessibilityRole="text">
          <View
            style={[
              styles.point,
              e.etat === 'fait' && styles.pointFait,
              e.etat === 'courant' && styles.pointCourant,
            ]}
          />
          <View style={styles.flexible}>
            <Text style={[styles.texte, e.etat === 'avenir' && styles.avenir]}>{e.libelle}</Text>
            {e.date ? (
              <Text style={styles.petitGauche}>
                {e.date}
                {e.auteur ? ` · ${e.auteur}` : ''}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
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
  boutonSecondaire: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: RAYONS.carte,
    borderWidth: 1.5,
    borderColor: PALETTE.action,
  },
  boutonSecondaireTexte: {
    fontSize: 16,
    fontWeight: '600',
    color: PALETTE.action,
    textAlign: 'center',
  },
  colonne: { gap: 12 },
  entete: { alignItems: 'center', gap: 6, paddingVertical: 12 },
  numero: { fontSize: 44, fontWeight: '800', letterSpacing: 1, color: PALETTE.texte },
  statut: { fontSize: 16, fontWeight: '600', color: PALETTE.identite },
  carte: {
    gap: 10,
    padding: 16,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  vignette: { width: 48, height: 48, borderRadius: RAYONS.carte },
  sansImage: { backgroundColor: PALETTE.fondBandeau },
  flexible: { flex: 1 },
  rangee: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  texte: { fontSize: 15, color: PALETTE.texte },
  fort: { fontSize: 16, fontWeight: '700', color: PALETTE.texte },
  total: { fontSize: 20, fontWeight: '700', color: PALETTE.texte },
  petit: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire, textAlign: 'center' },
  fantome: { height: 260, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  cible: { minHeight: 48, justifyContent: 'center' },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
  lienDanger: { fontSize: 15, fontWeight: '600', color: PALETTE.danger, textAlign: 'center' },
  panneau: {
    gap: 10,
    padding: 16,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondDanger,
  },
  petitGauche: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  puce: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    backgroundColor: PALETTE.fond,
  },
  puceChoisie: { borderColor: PALETTE.danger },
  puceTexte: { fontSize: 14, color: PALETTE.texte },
  puceTexteChoisie: { fontWeight: '700', color: PALETTE.danger },
  boutonDanger: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.danger,
  },
  boutonDangerTexte: { fontSize: 16, fontWeight: '700', color: PALETTE.texteInverse },
  eteint: { opacity: 0.6 },
  etape: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 36 },
  point: {
    width: 12,
    height: 12,
    marginTop: 5,
    borderRadius: 6,
    backgroundColor: PALETTE.bordure,
  },
  pointFait: { backgroundColor: PALETTE.identite },
  pointCourant: { backgroundColor: PALETTE.action },
  avenir: { color: PALETTE.texteSecondaire },
  puceAction: { borderColor: PALETTE.action },
  puceTexteAction: { fontWeight: '700', color: PALETTE.action },
  avertissement: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: PALETTE.texte,
    padding: 10,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
});
