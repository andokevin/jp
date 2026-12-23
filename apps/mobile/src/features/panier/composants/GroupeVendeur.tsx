/**
 * F3.1 — une boutique du panier (design §6) : en-tête, ses lignes, puis ses
 * frais et son total (F3.2). Les frais sont PAR boutique : l'acheteuse voit
 * ce que chaque livraison coûte avant d'arriver au total.
 */
import { useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { article, type cart } from '@jp/contracts';
import { ApiRequestFailed, Offline, type ScreenLanguage } from '@jp/identite';

import { BadgeVerifie } from '../../../design/BadgeVerifie.js';
import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { BoutonDestructifPlein, BoutonTexte, LienDestructif } from '../../../composants/boutons.js';
import { DialogueConfirmation } from '../../../composants/dialogue.js';
import { IconeCroix } from '../../../composants/icones.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { MinuteurReservation, type LibellesAchat } from '../../achat/index.js';
import { LIBELLES_PROMOTION, resteAvantLivraisonOfferte } from '../../promotion/index.js';
import type { LibellesPanier } from '../libelles.js';
import { montant, texteEstimation, texteLivraison } from '../panier-vue.js';

export function GroupeVendeur(props: {
  readonly l: LibellesPanier;
  readonly la: LibellesAchat;
  readonly groupe: cart.CartGroup;
  readonly recuMs: number;
  readonly surRetirer: (reservationId: string) => Promise<void>;
  readonly surArticle: (articleId: string) => void;
  /** F3.7 — commander cette boutique ; absent : pas de bouton. */
  readonly surCommander?: () => Promise<void>;
  /** Revue UX V2 — la langue du badge « Boutique vérifiée » partagé. */
  readonly langue?: ScreenLanguage;
}) {
  const { l, groupe: g } = props;
  const livraison = texteLivraison(g.delivery, l);
  const lp = LIBELLES_PROMOTION[props.langue ?? 'fr'];
  const reste = resteAvantLivraisonOfferte(g);
  const estimation = texteEstimation(g, l);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // La garde du double appui est une ref, lue à l'instant de l'appui.
  const occupe = useRef(false);
  const commandable = g.totalAriary !== null && !g.lines.some((x) => x.reservation.suspended);
  const commander = async () => {
    if (!props.surCommander || occupe.current) return;
    occupe.current = true;
    setEnCours(true);
    setErreur(null);
    try {
      await props.surCommander();
    } catch (e) {
      setErreur(
        e instanceof Offline
          ? l.horsLigne
          : e instanceof ApiRequestFailed && e.body?.message
            ? e.body.message
            : l.erreur,
      );
    } finally {
      occupe.current = false;
      setEnCours(false);
    }
  };
  return (
    <View style={styles.carte}>
      <View style={styles.entete}>
        {g.shop.logoUrl ? (
          <Image source={{ uri: g.shop.logoUrl }} style={styles.logo} />
        ) : (
          <View style={[styles.logo, styles.initiale]}>
            <Text style={styles.initialeTexte}>{g.shop.nom.slice(0, 1).toUpperCase()}</Text>
          </View>
        )}
        <Text style={styles.boutique} accessibilityRole="header" numberOfLines={1}>
          {g.shop.nom}
        </Text>
        {g.shop.verifiee ? (
          // Revue UX V2 — le badge partagé (violet, D-22), le même qu'en vitrine ;
          // sans langue fournie, l'ancienne mention reste.
          props.langue ? (
            <BadgeVerifie taille="small" langue={props.langue} />
          ) : (
            <Text style={styles.badge}>✓ {l.verifiee}</Text>
          )
        ) : null}
      </View>
      {g.lines.map((ligne) => (
        <LignePanier
          key={ligne.reservation.id}
          l={l}
          la={props.la}
          ligne={ligne}
          recuMs={props.recuMs}
          surRetirer={props.surRetirer}
          surArticle={props.surArticle}
        />
      ))}
      <View style={styles.pied}>
        <View style={styles.rangee}>
          <Text style={[styles.gris, livraison.alerte && styles.alerte]}>{livraison.texte}</Text>
          <Text style={[styles.gris, livraison.alerte && styles.alerte]}>{livraison.montant}</Text>
        </View>
        {/* V2-10 (F7.22, R-U8) — la livraison offerte, nommée ; ou ce qu'il manque. */}
        {g.shippingDiscountAriary > 0 ? (
          <View style={styles.rangee}>
            <Text style={[styles.gris, styles.offert]}>{lp.livraisonOfferte}</Text>
            <Text style={[styles.gris, styles.offert]}>
              − {montant(g.shippingDiscountAriary)} Ar
            </Text>
          </View>
        ) : reste !== null ? (
          <Text style={[styles.gris, styles.offert]}>{lp.plusQue(montant(reste))}</Text>
        ) : null}
        {/* V2-12 (F7.24, F7.9, R-U8) — l'offre de mon palier et mon code, nommés. */}
        {g.tierDiscountAriary > 0 ? (
          <View style={styles.rangee}>
            <Text style={[styles.gris, styles.offert]}>{lp.offrePalier(g.tierName ?? '')}</Text>
            <Text style={[styles.gris, styles.offert]}>− {montant(g.tierDiscountAriary)} Ar</Text>
          </View>
        ) : null}
        {g.codeDiscountAriary > 0 ? (
          <View style={styles.rangee}>
            <Text style={[styles.gris, styles.offert]}>{lp.votreCode}</Text>
            <Text style={[styles.gris, styles.offert]}>− {montant(g.codeDiscountAriary)} Ar</Text>
          </View>
        ) : null}
        {estimation ? <Text style={styles.gris}>{estimation}</Text> : null}
        <View style={styles.rangee}>
          <Text style={styles.texte}>{l.totalBoutique}</Text>
          <Text style={styles.fort}>
            {g.totalAriary === null
              ? `${montant(g.subtotalAriary)} Ar + …`
              : `${montant(g.totalAriary)} Ar`}
          </Text>
        </View>
        {props.surCommander && commandable && g.totalAriary !== null ? (
          <BoutonPrincipal
            libelle={l.commander.replace('{montant}', montant(g.totalAriary))}
            libelleAttente={l.commander.replace('{montant}', montant(g.totalAriary))}
            enCours={enCours}
            actif={!enCours}
            surAppui={() => void commander()}
          />
        ) : null}
        {erreur ? <MessageErreur texte={erreur} /> : null}
      </View>
    </View>
  );
}

function LignePanier(props: {
  readonly l: LibellesPanier;
  readonly la: LibellesAchat;
  readonly ligne: cart.CartLine;
  readonly recuMs: number;
  readonly surRetirer: (reservationId: string) => Promise<void>;
  readonly surArticle: (articleId: string) => void;
}) {
  const { l, ligne } = props;
  const r = ligne.reservation;
  const [enCours, setEnCours] = useState(false);
  // Revue UX V2 — retirer rend la réservation : une autre cliente peut la
  // prendre aussitôt. On demande d'abord *(heuristique 5)*.
  const [confirmer, setConfirmer] = useState(false);
  const variante = article.libelleVariante(ligne.size, ligne.color);
  const retirer = async () => {
    setConfirmer(false);
    if (enCours) return;
    setEnCours(true);
    try {
      await props.surRetirer(r.id);
    } catch {
      // La ligne reste ; le panier relu dit ce qu'il en est.
      setEnCours(false);
    }
  };
  return (
    <View style={[styles.ligne, enCours && styles.estompee]}>
      <Pressable
        onPress={() => props.surArticle(ligne.articleId)}
        accessibilityRole="link"
        // Une image seule : sans libellé, TalkBack annonçait « lien » et rien d'autre.
        accessibilityLabel={l.voirArticle.replace('{article}', ligne.name)}
      >
        {ligne.thumbUrl ? (
          <Image source={{ uri: ligne.thumbUrl }} style={styles.vignette} />
        ) : (
          <View style={[styles.vignette, styles.sansImage]} />
        )}
      </Pressable>
      <View style={styles.corps}>
        <Text style={styles.nom} numberOfLines={2}>
          {ligne.name}
        </Text>
        <Text style={styles.gris}>
          {[variante === '—' ? null : variante, `× ${r.quantity}`].filter(Boolean).join(' · ')}
        </Text>
        <MinuteurReservation l={props.la} reservation={r} recuMs={props.recuMs} />
      </View>
      <View style={styles.droite}>
        <Text style={styles.fort}>{montant(ligne.lineTotalAriary)} Ar</Text>
        {ligne.originalPriceAriary !== null ? (
          // V2-2 (F1.9) — le prix d'avant, barré ; le total reste le prix payé.
          <Text style={styles.barre}>{montant(ligne.originalPriceAriary * r.quantity)} Ar</Text>
        ) : null}
        {r.suspended ? (
          <Text style={styles.gris}>{l.enPaiement}</Text>
        ) : (
          // D-22 — retirer détruit une réservation : le lien rouge de F0.2,
          // jamais le framboise de l'achat.
          <LienDestructif
            texte={l.retirer}
            accessibilityLabel={l.retirerLibelle.replace('{article}', ligne.name)}
            actif={!enCours}
            surAppui={() => setConfirmer(true)}
          />
        )}
      </View>
      <DialogueConfirmation
        visible={confirmer}
        titre={l.retirerTitre.replace('{article}', ligne.name)}
        icone={<IconeCroix taille={22} couleur={PALETTE.danger} />}
        surFermeture={() => setConfirmer(false)}
        actions={
          <>
            <BoutonTexte texte={l.garder} surAppui={() => setConfirmer(false)} />
            <BoutonDestructifPlein
              texte={l.retirer}
              enCours={enCours}
              actif={!enCours}
              surAppui={() => void retirer()}
            />
          </>
        }
      >
        <Text style={styles.dialogueTexte}>{l.retirerTexte}</Text>
      </DialogueConfirmation>
    </View>
  );
}

const styles = StyleSheet.create({
  offert: { color: PALETTE.succes, fontWeight: '600' },
  carte: {
    gap: 12,
    padding: 16,
    marginBottom: 16,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    backgroundColor: PALETTE.fond,
  },
  entete: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 32, height: 32, borderRadius: 16 },
  initiale: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.fondIdentite,
  },
  initialeTexte: { fontSize: 15, fontWeight: '700', color: PALETTE.identite },
  boutique: { flexShrink: 1, fontSize: 16, fontWeight: '700', color: PALETTE.texte },
  badge: { fontSize: 13, color: PALETTE.succes },
  ligne: { flexDirection: 'row', gap: 12 },
  estompee: { opacity: 0.5 },
  vignette: { width: 64, height: 64, borderRadius: RAYONS.carte },
  sansImage: { backgroundColor: PALETTE.fondBandeau },
  corps: { flex: 1, gap: 4 },
  droite: { alignItems: 'flex-end', gap: 4 },
  nom: { fontSize: 15, fontWeight: '600', color: PALETTE.texte },
  pied: {
    gap: 6,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: PALETTE.bordure,
  },
  rangee: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  texte: { fontSize: 15, color: PALETTE.texte },
  fort: { fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  barre: { fontSize: 13, color: PALETTE.texteSecondaire, textDecorationLine: 'line-through' },
  gris: { flexShrink: 1, fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
  alerte: { color: PALETTE.danger },
  dialogueTexte: { fontSize: 15, lineHeight: 22, color: PALETTE.texte },
});
