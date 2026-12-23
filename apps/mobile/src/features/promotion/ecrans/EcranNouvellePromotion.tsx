/**
 * V2-10 (F7.22, F7.8, R-U10, R-U12) — « Nouvelle promotion », en un écran :
 * type et valeur, début et durée, périmètre, prévenir les abonnées, puis le
 * résumé (le net sur un article représentatif, ce qui ne bougera pas, la
 * règle de non-cumul) et « Lancer » / « Programmer ».
 */
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { MIN_TAP_TARGET } from '@jp/ui';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { UseNouvellePromotion } from '../hooks/useNouvellePromotion.js';
import type { LibellesPromotion } from '../libelles.js';
import { DEBUTS, DUREES_JOURS, demandeConfirmation, montantAr, texteNet } from '../vue.js';
import { Puces } from './Puces.js';

export interface ArticleChoisissable {
  readonly id: string;
  readonly name: string;
  readonly priceAriary: number;
}

export function EcranNouvellePromotion(props: {
  readonly l: LibellesPromotion;
  readonly n: UseNouvellePromotion;
  /** Mes articles, pour une sélection ; `null` tant qu'ils se chargent. */
  readonly articles: readonly ArticleChoisissable[] | null;
  readonly horsLigne: boolean;
  /** V2-12 (F7.24) — mes paliers (fidélisation active) ; vide : « tout le monde » seulement. */
  readonly paliers?: readonly { readonly id: string; readonly name: string }[];
  readonly surLancee: () => void;
  readonly surRetour: () => void;
}) {
  const { l, n } = props;
  const { f, apercu } = n;
  const livraison = f.type === 'free_shipping';
  return (
    <PageVerification
      titre={l.nouvelle}
      horsLigne={props.horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      <View style={styles.colonne}>
        <Puces
          titre={l.type}
          valeur={f.type}
          choix={(['percentage', 'amount', 'free_shipping'] as const).map((t) => ({
            valeur: t,
            libelle: l.types[t],
          }))}
          surChoix={(type) => n.changer({ type })}
        />
        {livraison ? (
          <>
            <ChampTexte
              label={l.minimum}
              valeur={f.minimum}
              exemple="30 000"
              enErreur={false}
              surSaisie={(minimum) => n.changer({ minimum })}
              keyboardType="number-pad"
            />
            <Text style={styles.gris}>{l.minimumAide}</Text>
            <Text style={styles.gris}>{l.livraisonAide}</Text>
          </>
        ) : (
          <ChampTexte
            label={f.type === 'percentage' ? l.valeurPourcent : l.valeurMontant}
            valeur={f.valeur}
            exemple={f.type === 'percentage' ? '20' : '5 000'}
            enErreur={false}
            surSaisie={(valeur) => n.changer({ valeur, confirmeForte: false })}
            keyboardType="number-pad"
          />
        )}
        {demandeConfirmation(f) ? (
          <Interrupteur
            libelle={l.confirmerForte}
            valeur={f.confirmeForte}
            surChange={(confirmeForte) => n.changer({ confirmeForte })}
          />
        ) : null}
        <Puces
          titre={l.debut}
          valeur={f.debut}
          choix={DEBUTS.map((d) => ({ valeur: d, libelle: l.debuts[d] }))}
          surChoix={(debut) => n.changer({ debut })}
        />
        <Puces
          titre={l.duree}
          valeur={f.dureeJours}
          choix={DUREES_JOURS.map((d) => ({ valeur: d, libelle: l.jours(d) }))}
          surChoix={(dureeJours) => n.changer({ dureeJours })}
        />
        {livraison ? null : (
          <Puces
            titre={l.perimetre}
            valeur={f.perimetre}
            choix={(['shop', 'selection'] as const).map((p) => ({
              valeur: p,
              libelle: l.perimetres[p],
            }))}
            surChoix={(perimetre) => n.changer({ perimetre })}
          />
        )}
        {!livraison && f.perimetre === 'selection' ? (
          <View style={styles.bloc}>
            <Text style={styles.titre}>{l.choisirArticles}</Text>
            {(props.articles ?? []).map((a) => {
              const choisi = f.articleIds.includes(a.id);
              return (
                <Pressable
                  key={a.id}
                  onPress={() =>
                    n.changer({
                      articleIds: choisi
                        ? f.articleIds.filter((x) => x !== a.id)
                        : [...f.articleIds, a.id],
                    })
                  }
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: choisi }}
                  style={[styles.article, choisi && styles.articleChoisi]}
                >
                  <Text style={styles.nom} numberOfLines={1}>
                    {a.name}
                  </Text>
                  <Text style={styles.gris}>{montantAr(a.priceAriary)} Ar</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        {!livraison && props.paliers && props.paliers.length > 0 ? (
          <Puces
            titre={l.pour}
            valeur={f.palier ?? 'tous'}
            choix={[
              { valeur: 'tous', libelle: l.toutLeMonde },
              ...props.paliers.map((p) => ({ valeur: p.id, libelle: l.palierEtPlus(p.name) })),
            ]}
            surChoix={(v) => n.changer({ palier: v === 'tous' ? null : v })}
          />
        ) : null}
        <Interrupteur
          libelle={
            f.palier
              ? l.prevenirClientes(apercu?.followers ?? 0)
              : l.prevenir(apercu?.followers ?? 0)
          }
          valeur={f.prevenir}
          surChange={(prevenir) => n.changer({ prevenir })}
        />

        {apercu ? (
          <View style={styles.resume} accessibilityLiveRegion="polite">
            {apercu.example ? <Text style={styles.net}>{texteNet(l, apercu.example)}</Text> : null}
            {livraison ? null : (
              <>
                <Text style={styles.texte}>{l.concernes(apercu.articleCount)}</Text>
                {apercu.betterPromoCount > 0 ? (
                  <Text style={styles.gris}>{l.gardent(apercu.betterPromoCount)}</Text>
                ) : null}
                {apercu.tooLowCount > 0 ? (
                  <Text style={styles.gris}>{l.tropBas(apercu.tooLowCount)}</Text>
                ) : null}
                <Text style={styles.gris}>{l.regleCumul}</Text>
              </>
            )}
          </View>
        ) : null}
        {n.probleme ? <MessageErreur texte={n.probleme} /> : null}
        {n.refus ? <MessageErreur texte={n.refus} /> : null}
        <BoutonPrincipal
          libelle={f.debut === 'maintenant' ? l.lancer : l.programmer}
          libelleAttente={l.envoi}
          enCours={n.envoi}
          actif={n.probleme === null && !n.envoi}
          surAppui={() => {
            void n.lancer().then((p) => {
              if (p) props.surLancee();
            });
          }}
        />
      </View>
    </PageVerification>
  );
}

function Interrupteur(props: {
  readonly libelle: string;
  readonly valeur: boolean;
  readonly surChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.interrupteur}>
      <Text style={[styles.texte, styles.flexible]}>{props.libelle}</Text>
      <Switch
        value={props.valeur}
        onValueChange={props.surChange}
        accessibilityLabel={props.libelle}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: ESPACE.l },
  bloc: { gap: ESPACE.s },
  titre: { fontSize: 15, fontWeight: '600', color: PALETTE.texte },
  texte: { fontSize: 15, color: PALETTE.texte },
  gris: { fontSize: 14, color: PALETTE.texteSecondaire },
  flexible: { flex: 1 },
  interrupteur: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.m,
    minHeight: MIN_TAP_TARGET,
  },
  article: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACE.m,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  articleChoisi: { borderColor: PALETTE.action, backgroundColor: PALETTE.fondBandeau },
  nom: { flex: 1, fontSize: 15, color: PALETTE.texte },
  resume: {
    gap: ESPACE.xs,
    padding: ESPACE.m,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
  },
  net: { fontSize: 16, fontWeight: '700', color: PALETTE.texte, lineHeight: 22 },
});
