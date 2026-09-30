/**
 * F3.3 — ajouter ou modifier une adresse (design §2). Les erreurs se
 * montrent à la frappe, mais seulement sur un champ déjà touché : un
 * formulaire vide ne s'ouvre pas tout en rouge.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { address } from '@jp/contracts';
import { SPACING, TYPOGRAPHY } from '@jp/ui';

import { ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { HAUTEUR_CONTROLE, PALETTE, RAYONS } from '../../../composants/theme.js';
import { fautesDe, type Formulaire, type Puce } from '../adresses-vue.js';
import type { LibellesAdresses } from '../libelles.js';

const PUCES: readonly Puce[] = ['maison', 'travail', 'autre'];

export function FormulaireAdresse(props: {
  readonly l: LibellesAdresses;
  readonly valeur: Formulaire;
  readonly surChange: (f: Formulaire) => void;
}) {
  const { l, valeur: f } = props;
  const [touches, setTouches] = useState<ReadonlySet<address.ChampAdresse>>(new Set());
  const fautes = fautesDe(f);
  const fautif = (c: address.ChampAdresse) => touches.has(c) && fautes.includes(c);
  const poser = (c: address.ChampAdresse, patch: Partial<Formulaire>) => {
    setTouches((t) => (t.has(c) ? t : new Set(t).add(c)));
    props.surChange({ ...f, ...patch });
  };

  return (
    <View>
      <Text style={styles.label}>{l.nom}</Text>
      <View style={styles.puces} accessibilityRole="radiogroup" accessibilityLabel={l.nom}>
        {PUCES.map((p) => {
          const choisie = p === f.puce;
          return (
            <Pressable
              key={p}
              onPress={() => props.surChange({ ...f, puce: p })}
              accessibilityRole="radio"
              // Revue — un « radio » s'annonce par `checked`, pas `selected`.
              accessibilityState={{ checked: choisie }}
              style={[styles.puce, choisie && styles.puceChoisie]}
            >
              <Text style={[styles.puceTexte, choisie && styles.puceTexteChoisie]}>{l[p]}</Text>
            </Pressable>
          );
        })}
      </View>
      {f.puce === 'autre' ? (
        <>
          <ChampTexte
            label={l.nom}
            valeur={f.label}
            exemple={l.nomLibre}
            enErreur={fautif('label')}
            surSaisie={(s) => poser('label', { label: s })}
            maxLength={address.BORNES_ADRESSE.label.max}
            returnKeyType="next"
          />
          {fautif('label') ? <MessageErreur texte={l.erreurs.label} /> : null}
        </>
      ) : null}

      <ChampTexte
        label={l.quartier}
        valeur={f.neighborhood}
        exemple="Analamahitsy"
        enErreur={fautif('neighborhood')}
        surSaisie={(s) => poser('neighborhood', { neighborhood: s })}
        autoCapitalize="words"
        maxLength={address.BORNES_ADRESSE.neighborhood.max}
        returnKeyType="next"
      />
      {fautif('neighborhood') ? <MessageErreur texte={l.erreurs.neighborhood} /> : null}

      <Text style={styles.label}>{l.reperes}</Text>
      <TextInput
        style={[styles.multi, fautif('landmarks') && styles.fautif]}
        value={f.landmarks}
        onChangeText={(s) => poser('landmarks', { landmarks: s })}
        placeholder={l.reperesExemple}
        placeholderTextColor={PALETTE.texteSecondaire}
        multiline
        accessibilityLabel={l.reperes}
        aria-invalid={fautif('landmarks')}
      />
      <View style={styles.ligne}>
        <Text style={[styles.aide, styles.flex]}>{l.reperesAide}</Text>
        <Text style={styles.aide}>
          {f.landmarks.trim().length}/{address.BORNES_ADRESSE.landmarks.max}
        </Text>
      </View>
      {fautif('landmarks') ? <MessageErreur texte={l.erreurs.landmarks} /> : null}

      <ChampTexte
        label={l.numero}
        valeur={f.recipientPhone}
        exemple="034 12 345 67"
        enErreur={fautif('recipientPhone')}
        surSaisie={(s) => poser('recipientPhone', { recipientPhone: s })}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        maxLength={20}
        returnKeyType="done"
      />
      <Text style={styles.aide}>{l.numeroAide}</Text>
      {fautif('recipientPhone') ? <MessageErreur texte={l.erreurs.recipientPhone} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    marginTop: SPACING.l,
    marginBottom: SPACING.s,
    fontSize: 13,
    letterSpacing: 13 * 0.08,
    color: PALETTE.texteSecondaire,
  },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.s },
  puce: {
    minHeight: 48,
    paddingHorizontal: SPACING.m,
    borderRadius: RAYONS.pilule,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    justifyContent: 'center',
  },
  puceChoisie: { borderColor: PALETTE.texte, borderWidth: 2, backgroundColor: PALETTE.fondBandeau },
  puceTexte: { fontSize: 15, color: PALETTE.texte },
  puceTexteChoisie: { fontWeight: '600' },
  multi: {
    minHeight: HAUTEUR_CONTROLE * 1.6,
    padding: 14,
    borderRadius: RAYONS.champ,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    fontSize: 16,
    color: PALETTE.texte,
    textAlignVertical: 'top',
  },
  fautif: { borderColor: PALETTE.danger },
  ligne: { flexDirection: 'row', gap: SPACING.s },
  flex: { flex: 1 },
  aide: {
    marginTop: SPACING.xs,
    fontSize: TYPOGRAPHY.small.size,
    lineHeight: TYPOGRAPHY.small.lineHeight,
    color: PALETTE.texteSecondaire,
  },
});
