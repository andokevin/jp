/**
 * V2-3 (F7.15) — « Mes abonnements » : une ligne par boutique suivie — le
 * nom, l'activité de la semaine, la cloche des promotions (R-Q6 : couper
 * sans se désabonner) et « Ne plus suivre ».
 *
 * Revue UX V2 — « Ne plus suivre » demande confirmation : la ligne disparaît
 * et on ne la retrouve que depuis la vitrine *(heuristiques 3 et 5)*. La
 * rangée des réglages passe à la ligne : en malgache, « Mandeha ny
 * fihenam-bidy » et « Aza arahina intsony » ne tiennent pas côte à côte sur
 * 360 dp.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import type { follow } from '@jp/contracts';
import { MIN_TAP_TARGET } from '@jp/ui';

import { PageVerification } from '../../verification/composants/cadre.js';
import {
  BoutonDestructifPlein,
  BoutonSecondaire,
  BoutonTexte,
  DialogueConfirmation,
  EtatChargement,
  EtatErreur,
  EtatVide,
  IconeSortie,
} from '../../../composants/index.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { UseMesAbonnements } from '../hooks/useMesAbonnements.js';
import type { LibellesAbonnements } from '../libelles.js';
import { activite } from '../vue.js';

export function EcranMesAbonnements(props: {
  readonly l: LibellesAbonnements;
  readonly liste: UseMesAbonnements;
  readonly surBoutique: (slug: string) => void;
  readonly surRetour: () => void;
}) {
  const { l, liste } = props;
  const e = liste.etat;
  const [annonce, setAnnonce] = useState<string | null>(null);
  // La boutique dont on demande confirmation avant de ne plus la suivre.
  const [aQuitter, setAQuitter] = useState<follow.FollowedShop | null>(null);

  const regler = async (f: follow.FollowedShop, on: boolean) => {
    const ok = await liste.regler(f, on);
    if (ok) {
      setAnnonce((on ? l.promosRetablies : l.promosCoupees).replace('{boutique}', f.boutique.nom));
    }
  };

  const confirmerQuitter = () => {
    if (aQuitter) void liste.nePlusSuivre(aQuitter);
    setAQuitter(null);
  };

  return (
    <PageVerification
      titre={l.mesAbonnements}
      horsLigne={e.etat === 'horsLigne'}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {annonce ? (
        <Text style={styles.annonce} accessibilityLiveRegion="polite">
          {annonce}
        </Text>
      ) : null}
      {e.etat === 'chargement' ? <EtatChargement texte={l.chargement} /> : null}
      {e.etat === 'erreur' || e.etat === 'horsLigne' ? (
        <EtatErreur
          texte={e.etat === 'erreur' ? l.erreur : l.horsLigne}
          horsLigne={e.etat === 'horsLigne'}
          reessayer={l.reessayer}
          surReessayer={liste.recharger}
        />
      ) : null}
      {e.etat === 'pret' && e.elements.length === 0 ? (
        <EtatVide titre={l.aucunAbonnement} aide={l.aucunAbonnementAide} />
      ) : null}
      {e.etat === 'pret'
        ? e.elements.map((f) => (
            <View key={f.boutique.id} style={styles.ligne}>
              <Pressable
                onPress={() => props.surBoutique(f.boutique.slug)}
                accessibilityRole="link"
                accessibilityLabel={`${f.boutique.nom}, ${activite(l, f)}`}
                style={styles.textes}
              >
                <Text style={styles.nom} numberOfLines={1}>
                  {f.boutique.nom} ›
                </Text>
                <Text style={[styles.gris, f.newArticles > 0 && styles.actif]}>
                  {activite(l, f)}
                </Text>
              </Pressable>
              <View style={styles.reglages}>
                <View style={styles.cloche}>
                  <Switch
                    value={f.promoNotifications}
                    onValueChange={(on) => void regler(f, on)}
                    accessibilityLabel={l.promosA11y.replace('{boutique}', f.boutique.nom)}
                  />
                  <Text style={styles.petit}>
                    {f.promoNotifications ? l.promosOn : l.promosOff}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setAQuitter(f)}
                  accessibilityRole="button"
                  accessibilityLabel={l.nePlusSuivreA11y.replace('{boutique}', f.boutique.nom)}
                  style={styles.quitter}
                >
                  <Text style={styles.lienNeutre}>{l.nePlusSuivre}</Text>
                </Pressable>
              </View>
            </View>
          ))
        : null}
      {e.etat === 'pret' && e.curseur ? (
        <View style={styles.suite}>
          <BoutonSecondaire libelle={l.voirPlus} surAppui={() => void liste.suite()} />
        </View>
      ) : null}

      <DialogueConfirmation
        visible={aQuitter !== null}
        titre={l.nePlusSuivreTitre.replace('{boutique}', aQuitter?.boutique.nom ?? '')}
        icone={<IconeSortie taille={22} couleur={PALETTE.danger} />}
        surFermeture={() => setAQuitter(null)}
        actions={
          <>
            <BoutonTexte texte={l.annuler} surAppui={() => setAQuitter(null)} />
            <BoutonDestructifPlein
              texte={l.nePlusSuivre}
              enCours={false}
              actif
              surAppui={confirmerQuitter}
            />
          </>
        }
      >
        <Text style={styles.dialogueTexte}>{l.nePlusSuivreTexte}</Text>
      </DialogueConfirmation>
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  annonce: {
    padding: ESPACE.s,
    borderRadius: RAYONS.carte,
    backgroundColor: PALETTE.fondBandeau,
    color: PALETTE.texte,
    fontSize: 14,
  },
  ligne: {
    paddingVertical: ESPACE.m,
    gap: ESPACE.s,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.bordure,
  },
  textes: { gap: 2, minHeight: MIN_TAP_TARGET, justifyContent: 'center' },
  nom: { fontSize: 16, fontWeight: '700', color: PALETTE.texte },
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  actif: { color: PALETTE.action, fontWeight: '600' },
  petit: { flexShrink: 1, fontSize: 13, color: PALETTE.texteSecondaire },
  reglages: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: ESPACE.m,
  },
  cloche: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.s, flexShrink: 1 },
  // 48 dp de cible : le texte seul en faisait 20.
  quitter: { minHeight: MIN_TAP_TARGET, justifyContent: 'center' },
  // Un lien neutre, pas framboise : quitter n'est pas l'action qu'on invite à faire.
  lienNeutre: {
    fontSize: 15,
    fontWeight: '600',
    color: PALETTE.texte,
    textDecorationLine: 'underline',
  },
  suite: { marginTop: ESPACE.m },
  dialogueTexte: { fontSize: 15, lineHeight: 22, color: PALETTE.texte },
});
