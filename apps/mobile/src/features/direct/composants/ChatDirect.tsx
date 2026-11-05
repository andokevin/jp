/**
 * V2-4a (F2.10, F2.11) — le chat d'un direct : les derniers messages, du plus
 * ancien au plus récent, et le champ d'écriture. Côté boutique, un appui long
 * masque (ou rétablit) un message.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { live } from '@jp/contracts';

import { ESPACE, HAUTEUR_CONTROLE, PALETTE, RAYONS } from '../../../composants/index.js';
import type { LibellesDirect } from '../libelles.js';
import { auteur } from '../vue.js';

/** Les derniers messages montrés : le reste défile hors de l'écran. */
const MONTRES = 40;

export function ChatDirect(props: {
  readonly l: LibellesDirect;
  readonly messages: readonly live.LiveMessage[];
  readonly boutique: string;
  /** `false` : la ligne d'invitation à se connecter remplace le champ. */
  readonly peutEcrire: boolean;
  readonly envoi: boolean;
  readonly refus: string | null;
  readonly surEnvoyer: (texte: string) => Promise<boolean>;
  /** Côté boutique : masquer ou rétablir. */
  readonly surModerer?: (m: live.LiveMessage) => void;
}) {
  const { l } = props;
  const [texte, setTexte] = useState('');
  const envoyer = async () => {
    const t = texte.trim();
    if (!t) return;
    if (await props.surEnvoyer(t)) setTexte('');
  };
  return (
    <View style={styles.bloc}>
      <Text style={styles.titre} accessibilityRole="header">
        {l.chat}
      </Text>
      {props.messages.slice(-MONTRES).map((m) => (
        <Pressable
          key={m.id}
          {...(props.surModerer ? { onLongPress: () => props.surModerer?.(m) } : {})}
          accessibilityHint={props.surModerer ? (m.hidden ? l.retablir : l.masquer) : undefined}
          style={[styles.message, m.hidden && styles.masque]}
        >
          <Text style={[styles.auteur, m.fromShop && styles.boutique]}>
            {auteur(l, m, props.boutique)}
            {m.hidden ? ` · ${l.masque}` : ''}
          </Text>
          <Text style={styles.texte}>{m.text}</Text>
        </Pressable>
      ))}
      {props.peutEcrire ? (
        <View style={styles.rangee}>
          <TextInput
            value={texte}
            onChangeText={setTexte}
            onSubmitEditing={() => void envoyer()}
            placeholder={l.ecrire}
            placeholderTextColor={PALETTE.texteSecondaire}
            maxLength={live.LIVE_MESSAGE_MAX}
            returnKeyType="send"
            accessibilityLabel={l.ecrire}
            style={styles.champ}
          />
          <Pressable
            onPress={() => void envoyer()}
            disabled={props.envoi || texte.trim().length === 0}
            accessibilityRole="button"
            style={styles.envoyer}
          >
            <Text style={styles.envoyerTexte}>{l.envoyer}</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.gris}>{l.connexionChat}</Text>
      )}
      {props.refus ? (
        <Text style={styles.refus} accessibilityLiveRegion="polite">
          {props.refus === 'coordonnees'
            ? l.coordonnees
            : props.refus === 'erreur'
              ? l.erreur
              : props.refus}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: ESPACE.s },
  titre: { fontSize: 17, fontWeight: '700', color: PALETTE.texte },
  message: { paddingVertical: 4, gap: 1 },
  masque: { opacity: 0.45 },
  auteur: { fontSize: 13, fontWeight: '700', color: PALETTE.texteSecondaire },
  boutique: { color: PALETTE.action },
  texte: { fontSize: 15, color: PALETTE.texte },
  rangee: { flexDirection: 'row', gap: ESPACE.s, alignItems: 'center' },
  champ: {
    flex: 1,
    minHeight: HAUTEUR_CONTROLE,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYONS.pilule,
    borderWidth: 1.5,
    borderColor: PALETTE.bordure,
    fontSize: 15,
    color: PALETTE.texte,
  },
  envoyer: { minHeight: 44, paddingHorizontal: ESPACE.s, justifyContent: 'center' },
  envoyerTexte: { fontSize: 15, fontWeight: '700', color: PALETTE.action },
  gris: { fontSize: 14, color: PALETTE.texteSecondaire },
  refus: { fontSize: 14, color: PALETTE.danger },
});
