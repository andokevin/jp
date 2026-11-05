/**
 * V2-2 — la feuille « Promotion » d'un article (F1.9)
 *
 * Le prix payé pendant la promotion et sa durée ; le prix barré est affiché,
 * jamais saisi (RB7). La remise se lit pendant la frappe, et une remise hors
 * bornes éteint le bouton avec sa raison (la règle du contrat).
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { article as contrat } from '@jp/contracts';

import { BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { FeuilleModale } from '../../../composants/dialogue.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import { formaterPrix, saisiePrix } from '../formulaire.js';
import type { LibellesArticle } from '../libelles.js';
import { dureeProche, finDans, lirePromo, prixReference } from '../promo-vue.js';

export function FeuillePromo(props: {
  readonly l: LibellesArticle;
  readonly fiche: contrat.ArticleOwn;
  readonly envoi: boolean;
  readonly erreur: string | null;
  readonly surFermeture: () => void;
  readonly surValider: (saisie: contrat.ArticlePromoSet) => void;
}) {
  const { l, fiche } = props;
  const reference = prixReference(fiche);
  const [prix, setPrix] = useState(fiche.promo ? saisiePrix(String(fiche.priceAriary)) : '');
  const [jours, setJours] = useState(dureeProche(fiche.promo?.endsAt ?? null));
  const lu = lirePromo(prix, reference);
  const pret = lu.prix !== null && lu.probleme === null && !props.envoi;

  return (
    <FeuilleModale visible surFermeture={props.surFermeture}>
      <View style={styles.colonne}>
        <Text style={styles.titre} accessibilityRole="header">
          {fiche.promo ? l.modifierPromo : l.mettreEnPromo}
        </Text>
        <Text style={styles.gris}>{l.prixAvant.replace('{prix}', formaterPrix(reference))}</Text>
        <ChampTexte
          label={l.prixPromo}
          valeur={prix}
          exemple={saisiePrix(String(Math.round((reference * 0.8) / 100) * 100))}
          enErreur={lu.probleme !== null}
          surSaisie={(v) => setPrix(saisiePrix(v))}
          keyboardType="number-pad"
          unite="Ar"
        />
        {lu.probleme ? (
          <MessageErreur texte={l.promoProblemes[lu.probleme]} />
        ) : lu.remise > 0 ? (
          <Text style={styles.remise}>{l.remiseVue.replace('{p}', String(lu.remise))}</Text>
        ) : null}
        <Text style={styles.sousTitre}>{l.dureePromo}</Text>
        <View style={styles.puces}>
          {contrat.PROMO_DUREES_JOURS.map((d) => (
            <Pressable
              key={d}
              onPress={() => setJours(d)}
              accessibilityRole="button"
              accessibilityState={{ selected: jours === d }}
              style={[styles.puce, jours === d && styles.puceChoisie]}
            >
              <Text style={[styles.puceTexte, jours === d && styles.puceTexteChoisie]}>
                {jours === d ? `✓ ${l.jours(d)}` : l.jours(d)}
              </Text>
            </Pressable>
          ))}
        </View>
        {props.erreur ? <MessageErreur texte={props.erreur} /> : null}
        <BoutonPrincipal
          libelle={fiche.promo ? l.enregistrer : l.lancerPromo}
          libelleAttente={l.enregistrement}
          enCours={props.envoi}
          actif={pret}
          surAppui={() => {
            if (lu.prix === null) return;
            props.surValider({ priceAriary: lu.prix, endsAt: finDans(jours) });
          }}
        />
      </View>
    </FeuilleModale>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: ESPACE.m, paddingBottom: ESPACE.m },
  titre: { fontSize: 20, fontWeight: '700', color: PALETTE.texte },
  sousTitre: { fontSize: 15, fontWeight: '700', color: PALETTE.texte },
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  // D-22 — la remise est framboise : en rouge, elle se lisait comme une erreur de saisie.
  remise: { fontSize: 15, fontWeight: '700', color: PALETTE.action },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.s },
  puce: {
    minHeight: 40,
    paddingHorizontal: ESPACE.m,
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1.5,
    borderColor: PALETTE.bordure,
  },
  puceChoisie: { borderColor: PALETTE.action, backgroundColor: PALETTE.action },
  puceTexte: { fontSize: 14, color: PALETTE.texte },
  puceTexteChoisie: { color: PALETTE.texteInverse, fontWeight: '700' },
});
