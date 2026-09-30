/**
 * F1.15 — la feuille « Je prends » (design §2, §3). **Partagée direct et
 * catalogue** (RA-1) : elle reçoit l'article, ses variantes et l'origine,
 * et ne connaît rien d'un direct. Toutes les décisions sont dans
 * `feuille.ts` ; ce composant affiche l'étape et relaie les appuis.
 *
 * Cycle de vie :
 *   1. ouverture → `etatInitial` (reprise, sinon taille préférée) ;
 *   2. « Je prends » → `envoyer`, puis `surReserver(...)` rend l'issue →
 *      `issue` choisit l'étape ;
 *   3. rupture → `surRupture()` : l'appelant relit la fiche, les variantes
 *      reçues ici changent, `autresDisponibles` montre ce qui reste ;
 *   4. fermeture → rien n'est annulé d'office : une réservation posée court
 *      jusqu'à son terme (l'acheteuse peut rouvrir la feuille).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { article, type reservation } from '@jp/contracts';
import { ariary, formatBare, multiply } from '@jp/money';

import { BoutonPrincipal } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import * as f from '../feuille.js';
import type { Issue } from '../hooks/useReservation.js';
import type { LibellesAchat } from '../libelles.js';
import { CarteFile } from './CartesReservation.js';
import { MinuteurReservation } from './MinuteurReservation.js';

export interface ArticleFeuille {
  readonly id: string;
  readonly name: string;
  readonly priceAriary: number;
  /** La vignette (`thumb`), ou rien. */
  readonly vignette: string | null;
}

export function FeuilleJePrends(props: {
  readonly l: LibellesAchat;
  readonly visible: boolean;
  readonly article: ArticleFeuille;
  readonly variantes: readonly f.VarianteFeuille[];
  readonly origine: reservation.ReservationOrigin;
  readonly preferee: string | null;
  readonly reprise?: { readonly variantId: string | null; readonly quantite: number };
  /** La réservation en cours, et l'instant de sa réception (minuteur). */
  readonly reservationCourante: reservation.Reservation | null;
  readonly recuMs: number;
  readonly surReserver: (saisie: reservation.ReservationCreate) => Promise<Issue>;
  readonly surAnnuler: () => void;
  readonly surRupture: () => void;
  readonly surFermer: () => void;
  readonly surVoirBoutique: () => void;
  /** L'étape suivante une fois réservée (invitée : l'inscription ; plus tard : le paiement). */
  readonly suite?: { readonly libelle: string; readonly surAppui: () => void };
  /** La durée annoncée une fois réservée (« Il est à vous pendant 30 minutes »). */
  readonly dureeMinutes: number;
  /** D4 — au retour après inscription : la demande repart d'elle-même à l'ouverture. */
  readonly envoyerAuto?: boolean;
}) {
  const { l, variantes } = props;
  const [etat, setEtat] = useState<f.EtatFeuille>(() =>
    f.etatInitial(variantes, props.preferee, props.reprise),
  );
  const ouverte = useRef(false);

  // Rouverte : on repart de la réservation en cours, sinon du choix.
  useEffect(() => {
    if (props.visible && !ouverte.current) {
      const r = props.reservationCourante;
      setEtat(
        r && (r.status === 'active' || r.status === 'queued')
          ? { etape: r.status === 'active' ? 'reservee' : 'enFile', reservation: r }
          : f.etatInitial(variantes, props.preferee, props.reprise),
      );
    }
    ouverte.current = props.visible;
  }, [props.visible, props.reservationCourante, props.preferee, props.reprise, variantes]);

  // D4 — la même demande, renvoyée une fois l'état initial posé (reprise).
  // Revue : pas si une réservation vivante est déjà affichée.
  const auto = useRef(false);
  useEffect(() => {
    if (!props.visible || !props.envoyerAuto || auto.current) return;
    const r = props.reservationCourante;
    if (r && (r.status === 'active' || r.status === 'queued')) return;
    if (etat.etape !== 'choix' || !f.peutEnvoyer(etat, variantes)) return;
    auto.current = true;
    void envoyer();
    // `envoyer` lit l'état courant ; le relancer à chaque rendu renverrait.
  }, [props.visible, props.envoyerAuto, props.reservationCourante, etat, variantes]);

  // Revue — la taille du profil, arrivée après l'ouverture, s'applique encore.
  useEffect(() => {
    setEtat((e) => f.appliquerPreferee(e, variantes, props.preferee));
  }, [props.preferee, variantes]);

  // La réservation relue (minuteur, file servie, expirée) fait avancer l'étape.
  useEffect(() => {
    const r = props.reservationCourante;
    setEtat((e) => {
      if (e.etape !== 'reservee' && e.etape !== 'enFile') return e;
      if (!r || r.id !== e.reservation.id) return e;
      if (r.status === 'active') return { etape: 'reservee', reservation: r };
      if (r.status === 'queued') return { etape: 'enFile', reservation: r };
      return f.etatInitial(variantes, props.preferee);
    });
  }, [props.reservationCourante, variantes, props.preferee]);

  // Revue — le garde du double appui est une référence, posée de façon
  // synchrone : deux appuis avant le rendu suivant liraient le même état.
  const enVol = useRef(false);
  const envoyer = async () => {
    const e = f.envoyer(etat, variantes);
    if (e.etape !== 'envoi' || enVol.current) return;
    enVol.current = true;
    setEtat(e);
    try {
      const r = await props.surReserver({
        variantId: e.variantId,
        quantity: e.quantite,
        origin: props.origine,
      });
      const suivant = f.issue(e, r);
      setEtat(suivant);
      if (suivant.etape === 'rupture') props.surRupture();
    } finally {
      enVol.current = false;
    }
  };
  const reste = f.resteApresRupture(etat, variantes);

  const choisie =
    etat.etape === 'choix' ? variantes.find((v) => v.id === etat.variantId) : undefined;

  return (
    <Modal
      visible={props.visible}
      transparent
      animationType="slide"
      onRequestClose={props.surFermer}
    >
      <Pressable
        style={styles.voile}
        onPress={props.surFermer}
        accessibilityRole="button"
        accessibilityLabel={l.fermer}
      />
      <SafeAreaView edges={['bottom']} style={styles.feuille}>
        <View style={styles.poignee} importantForAccessibility="no" />
        <EnTete l={l} a={props.article} />
        {etat.etape === 'choix' || etat.etape === 'envoi' || etat.etape === 'erreur' ? (
          <>
            <Variantes
              l={l}
              variantes={variantes}
              choisie={etat.variantId}
              surChoisir={(id) => setEtat((e) => f.choisir(e, variantes, id))}
            />
            {etat.etape === 'choix' && f.quantiteDemandee(choisie) ? (
              <Quantite
                l={l}
                valeur={etat.quantite}
                max={f.quantiteMax(choisie)}
                surChanger={(q) => setEtat((e) => f.changerQuantite(e, variantes, q))}
              />
            ) : null}
            <Total l={l} prix={props.article.priceAriary} quantite={etat.quantite} />
            {etat.etape === 'erreur' ? (
              <Text style={styles.alerte} accessibilityRole="alert">
                {etat.horsLigne ? l.pasDeConnexion : l.erreurReserver}
              </Text>
            ) : null}
            <BoutonPrincipal
              libelle={etat.etape === 'erreur' ? l.reessayer : l.jePrends}
              libelleAttente={l.unInstant}
              enCours={etat.etape === 'envoi'}
              actif={f.peutEnvoyer(etat, variantes)}
              surAppui={() => void envoyer()}
            />
          </>
        ) : null}
        {etat.etape === 'reservee' ? (
          <View style={styles.bloc}>
            <MinuteurReservation l={l} reservation={etat.reservation} recuMs={props.recuMs} />
            <Text style={styles.texte}>
              {l.aVous.replace('{minutes}', String(props.dureeMinutes))}
            </Text>
            {props.suite ? (
              <BoutonPrincipal
                libelle={props.suite.libelle}
                libelleAttente={props.suite.libelle}
                enCours={false}
                actif
                surAppui={props.suite.surAppui}
              />
            ) : null}
            <Lien texte={l.annulerReservation} surAppui={props.surAnnuler} />
          </View>
        ) : null}
        {etat.etape === 'enFile' ? (
          <CarteFile
            l={l}
            position={etat.reservation.position ?? 1}
            surQuitter={props.surAnnuler}
          />
        ) : null}
        {etat.etape === 'rupture' ? (
          <View style={styles.bloc} accessibilityLiveRegion="polite">
            <Text style={styles.titre} accessibilityRole="header">
              {reste > 0 ? l.resteSeulement.replace('{n}', String(reste)) : l.ruptureTitre}
            </Text>
            {reste > 0 ? null : <Text style={styles.texte}>{l.ruptureCorps}</Text>}
            {f.autresDisponibles(etat, variantes).length > 0 ? (
              <>
                <Text style={styles.section}>{l.encoreDisponible}</Text>
                <Variantes
                  l={l}
                  variantes={f.autresDisponibles(etat, variantes)}
                  choisie={null}
                  surChoisir={(id) => setEtat((e) => f.choisir(e, variantes, id))}
                />
              </>
            ) : (
              <BoutonPrincipal
                libelle={l.voirBoutique}
                libelleAttente={l.voirBoutique}
                enCours={false}
                actif
                surAppui={props.surVoirBoutique}
              />
            )}
          </View>
        ) : null}
        {etat.etape === 'indisponible' ? (
          <View style={styles.bloc}>
            <Text style={styles.texte} accessibilityRole="alert">
              {etat.motif === 'encaissement' ? l.encaissementFerme : l.plusPropose}
            </Text>
            <Lien texte={l.fermer} surAppui={props.surFermer} />
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

function EnTete(props: { readonly l: LibellesAchat; readonly a: ArticleFeuille }) {
  return (
    <View style={styles.entete}>
      {props.a.vignette ? (
        <Image source={{ uri: props.a.vignette }} style={styles.vignette} />
      ) : (
        <View style={[styles.vignette, styles.sansImage]} />
      )}
      <View style={styles.enteteTexte}>
        <Text style={styles.nom} numberOfLines={2}>
          {props.a.name}
        </Text>
        <Text style={styles.prix}>{formatBare(ariary(props.a.priceAriary))} Ar</Text>
      </View>
    </View>
  );
}

function Variantes(props: {
  readonly l: LibellesAchat;
  readonly variantes: readonly f.VarianteFeuille[];
  readonly choisie: string | null;
  readonly surChoisir: (id: string) => void;
}) {
  // Une seule variante sans taille ni couleur : rien à choisir, rien à montrer.
  const seule = props.variantes.length === 1 ? props.variantes[0]! : null;
  if (seule && article.libelleVariante(seule.size, seule.color) === '—') return null;
  return (
    <View style={styles.bloc}>
      <Text style={styles.section}>{props.l.variantes}</Text>
      <View style={styles.pastilles} accessibilityRole="radiogroup">
        {props.variantes.map((v) => {
          const libelle = article.libelleVariante(v.size, v.color);
          const choisie = v.id === props.choisie;
          return (
            <Pressable
              key={v.id}
              onPress={() => props.surChoisir(v.id)}
              disabled={v.soldOut}
              accessibilityRole="radio"
              // Revue — un bouton radio s'annonce « coché », pas « sélectionné ».
              accessibilityState={{ checked: choisie, disabled: v.soldOut }}
              accessibilityLabel={
                v.soldOut ? props.l.varianteEpuisee.replace('{variante}', libelle) : libelle
              }
              style={[styles.pastille, choisie && styles.choisie, v.soldOut && styles.epuisee]}
            >
              <Text style={[styles.texte, v.soldOut && styles.barre]}>
                {libelle}
                {choisie ? ' ✓' : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Quantite(props: {
  readonly l: LibellesAchat;
  readonly valeur: number;
  readonly max: number;
  readonly surChanger: (q: number) => void;
}) {
  return (
    <View style={styles.ligne}>
      <Text style={styles.section}>{props.l.quantite}</Text>
      <View style={styles.compteur}>
        <Rond
          texte="−"
          libelle={props.l.moins}
          actif={props.valeur > 1}
          surAppui={() => props.surChanger(props.valeur - 1)}
        />
        <Text style={styles.valeur} accessibilityLiveRegion="polite">
          {props.valeur}
        </Text>
        <Rond
          texte="+"
          libelle={props.l.plus}
          actif={props.valeur < props.max}
          surAppui={() => props.surChanger(props.valeur + 1)}
        />
      </View>
    </View>
  );
}

function Rond(props: {
  readonly texte: string;
  readonly libelle: string;
  readonly actif: boolean;
  readonly surAppui: () => void;
}) {
  return (
    <Pressable
      onPress={props.surAppui}
      disabled={!props.actif}
      accessibilityRole="button"
      accessibilityLabel={props.libelle}
      accessibilityState={{ disabled: !props.actif }}
      style={[styles.rond, !props.actif && styles.eteint]}
    >
      <Text style={styles.rondTexte}>{props.texte}</Text>
    </Pressable>
  );
}

/**
 * RB7 — le sous-total, et la phrase qui dit que les frais viennent AVANT tout
 * paiement. F3.2 / F3.5 remplaceront ce bloc par le récapitulatif complet.
 */
function Total(props: {
  readonly l: LibellesAchat;
  readonly prix: number;
  readonly quantite: number;
}) {
  return (
    <View style={styles.bloc}>
      <View style={styles.ligne}>
        <Text style={styles.texte}>{props.l.sousTotal}</Text>
        <Text style={styles.prix}>
          {formatBare(multiply(ariary(props.prix), props.quantite))} Ar
        </Text>
      </View>
      <Text style={styles.gris}>{props.l.fraisPlusTard}</Text>
    </View>
  );
}

function Lien(props: { readonly texte: string; readonly surAppui: () => void }): ReactNode {
  return (
    <Pressable onPress={props.surAppui} accessibilityRole="button" style={styles.lien}>
      <Text style={styles.lienTexte}>{props.texte}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  voile: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  feuille: {
    gap: 16,
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderTopLeftRadius: RAYONS.champ,
    borderTopRightRadius: RAYONS.champ,
    backgroundColor: PALETTE.fond,
  },
  poignee: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    marginTop: 8,
    borderRadius: 2,
    backgroundColor: PALETTE.bordure,
  },
  entete: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  vignette: { width: 56, height: 56, borderRadius: RAYONS.carte },
  sansImage: { backgroundColor: PALETTE.fondBandeau },
  enteteTexte: { flex: 1, gap: 2 },
  nom: { fontSize: 16, fontWeight: '600', color: PALETTE.texte },
  prix: { fontSize: 16, fontWeight: '700', color: PALETTE.texte },
  bloc: { gap: 8 },
  section: { fontSize: 13, fontWeight: '700', color: PALETTE.texteSecondaire },
  pastilles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pastille: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: RAYONS.case,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  choisie: { borderWidth: 2, borderColor: PALETTE.texte },
  epuisee: { backgroundColor: PALETTE.fondBandeau },
  barre: { textDecorationLine: 'line-through', color: PALETTE.texteSecondaire },
  ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  compteur: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rond: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eteint: { opacity: 0.4 },
  rondTexte: { fontSize: 22, color: PALETTE.texte },
  valeur: {
    minWidth: 24,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    color: PALETTE.texte,
  },
  titre: { fontSize: 18, fontWeight: '700', color: PALETTE.texte },
  texte: { fontSize: 15, lineHeight: 21, color: PALETTE.texte },
  gris: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
  alerte: { fontSize: 15, color: PALETTE.danger },
  lien: { minHeight: 48, justifyContent: 'center', alignSelf: 'center' },
  lienTexte: { fontSize: 15, color: PALETTE.texte, textDecorationLine: 'underline' },
});
