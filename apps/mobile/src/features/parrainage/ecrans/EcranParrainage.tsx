/**
 * V2-9 (F7.12) — Moi › Parrainage. De haut en bas : inviter une amie (le
 * code, les règles, le partage), inviter une boutique (si j'en ai une), mes
 * bons, puis « J'ai un code ». Les règles viennent du serveur : un réglage
 * d'exploitation change l'écran sans nouvelle version.
 */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { referral } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonSecondaire, EtatChargement, EtatErreur } from '../../../composants/etats.js';
import { BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { UseParrainage } from '../hooks/useParrainage.js';
import type { LibellesParrainage } from '../libelles.js';
import { bonsTries, codeLisible, dateLongue, montantAr, peutSaisirCode } from '../vue.js';

export function EcranParrainage(props: {
  readonly l: LibellesParrainage;
  readonly p: UseParrainage;
  readonly surRetour: () => void;
}) {
  const { l, p } = props;
  const e = p.etat;
  return (
    <PageVerification
      titre={l.titre}
      horsLigne={e.etat === 'erreur' && e.horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {e.etat === 'chargement' ? <EtatChargement texte={l.chargement} /> : null}
      {e.etat === 'erreur' ? (
        <EtatErreur
          texte={e.horsLigne ? l.horsLigne : l.erreur}
          horsLigne={e.horsLigne}
          reessayer={l.reessayer}
          surReessayer={p.lire}
        />
      ) : null}
      {e.etat === 'pret' ? <Contenu l={l} p={p} r={e.resume} /> : null}
    </PageVerification>
  );
}

function Contenu(props: {
  readonly l: LibellesParrainage;
  readonly p: UseParrainage;
  readonly r: referral.ReferralSummary;
}) {
  const { l, p, r } = props;
  const [saisie, setSaisie] = useState('');
  const bons = bonsTries(r.vouchers);
  return (
    <View style={styles.colonne}>
      {r.discountAvailable ? (
        <Text style={styles.bandeau}>{l.remiseAttend(r.rules.discountPercent)}</Text>
      ) : null}

      <View style={styles.carte}>
        <Text style={styles.titre} accessibilityRole="header">
          {l.inviterAmie}
        </Text>
        <Text style={styles.texte}>
          {l.reglesAmie(
            r.rules.discountPercent,
            montantAr(r.rules.discountMaxAriary),
            montantAr(r.rules.voucherAriary),
            r.rules.voucherDays,
          )}
        </Text>
        <Code l={l} code={r.codes.acheteuse} />
        <BoutonSecondaire libelle={l.partager} surAppui={() => p.partager('acheteuse')} />
        <Text style={styles.gris}>
          {l.compteAmies(r.filleules.acheteuse.pending, r.filleules.acheteuse.validated)}
        </Text>
      </View>

      {r.codes.boutique ? (
        <View style={styles.carte}>
          <Text style={styles.titre} accessibilityRole="header">
            {l.inviterBoutique}
          </Text>
          <Text style={styles.texte}>{l.reglesBoutique(r.rules.commissionDays)}</Text>
          <Code l={l} code={r.codes.boutique} />
          <BoutonSecondaire libelle={l.partager} surAppui={() => p.partager('boutique')} />
          <Text style={styles.gris}>
            {l.compteBoutiques(r.filleules.boutique.pending, r.filleules.boutique.validated)}
          </Text>
          {r.commissionReducedUntil ? (
            <Text style={styles.vif}>
              {l.commissionReduite(dateLongue(l, r.commissionReducedUntil))}
            </Text>
          ) : null}
        </View>
      ) : null}

      {bons.length > 0 ? (
        <View style={styles.bloc}>
          <Text style={styles.titre} accessibilityRole="header">
            {l.mesBons}
          </Text>
          {bons.map((b) => (
            <View key={b.id} style={styles.ligne}>
              <View style={styles.flexible}>
                <Text style={styles.nom}>{l.bon(montantAr(b.amountAriary))}</Text>
                <Text style={styles.gris}>{l.expireLe(dateLongue(l, b.expiresAt))}</Text>
              </View>
              <Text style={[styles.statut, b.status === 'disponible' && styles.vif]}>
                {l.statuts[b.status]}
              </Text>
            </View>
          ))}
          <Text style={styles.gris}>{l.bonAide(montantAr(r.rules.voucherMinOrderAriary))}</Text>
        </View>
      ) : null}

      {r.invitee.map((i) => (
        <Text key={i.type} style={styles.gris}>
          {l.invitee[i.type]}
        </Text>
      ))}

      {peutSaisirCode(r) ? (
        <View style={styles.bloc}>
          <Text style={styles.titre} accessibilityRole="header">
            {l.jaiUnCode}
          </Text>
          <ChampTexte
            label={l.champCode}
            valeur={saisie}
            exemple={l.exempleCode}
            enErreur={p.refus !== null}
            surSaisie={setSaisie}
            autoCapitalize="characters"
            maxLength={20}
          />
          {p.refus ? <MessageErreur texte={p.refus} /> : null}
          <BoutonPrincipal
            libelle={l.valider}
            libelleAttente={l.envoi}
            enCours={p.envoi}
            actif={saisie.trim().length > 0 && !p.envoi}
            surAppui={() => {
              void p.rejoindre(saisie).then((ok) => {
                if (ok) setSaisie('');
              });
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

function Code(props: { readonly l: LibellesParrainage; readonly code: string }) {
  return (
    <View style={styles.code} accessible accessibilityLabel={`${props.l.monCode} ${props.code}`}>
      <Text style={styles.gris}>{props.l.monCode}</Text>
      <Text style={styles.codeTexte} selectable>
        {codeLisible(props.code)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: ESPACE.l },
  bandeau: {
    padding: ESPACE.s,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
    color: PALETTE.texte,
    fontSize: 15,
  },
  carte: {
    gap: ESPACE.s,
    padding: ESPACE.m,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  bloc: { gap: ESPACE.s },
  titre: { fontSize: 18, fontWeight: '700', color: PALETTE.texte },
  texte: { fontSize: 15, color: PALETTE.texte, lineHeight: 21 },
  gris: { fontSize: 14, color: PALETTE.texteSecondaire },
  vif: { color: PALETTE.succes, fontWeight: '600' },
  code: { alignItems: 'center', paddingVertical: ESPACE.s, gap: 2 },
  codeTexte: { fontSize: 26, fontWeight: '700', letterSpacing: 2, color: PALETTE.texte },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.m,
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.bordure,
  },
  flexible: { flex: 1, gap: 2 },
  nom: { fontSize: 16, fontWeight: '600', color: PALETTE.texte },
  statut: { fontSize: 14, fontWeight: '600', color: PALETTE.texteSecondaire },
});
