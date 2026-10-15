/**
 * F1.10 — la pastille du minuteur (design §1) : réservé, urgent (≤ 60 s,
 * ambre), suspendu (gris, aucun chiffre). L'état « expiré » est la carte
 * `CarteExpiree`.
 *
 * Revue : le décompte vit ICI (`useMinuteur`) — seule la pastille se
 * redessine chaque seconde. Les annonces au lecteur d'écran passent par
 * `AccessibilityInfo.announceForAccessibility` quand le palier change
 * (chaque minute ronde, 30 s) : une région « live » qui change de texte
 * chaque seconde serait lue en continu sur Android, et iOS ne l'annonce pas.
 */
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import type { reservation } from '@jp/contracts';

import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { useMinuteur } from '../hooks/useMinuteur.js';
import { annonce, type LibellesAchat } from '../libelles.js';

const AMBRE = '#F5B83D';

export function MinuteurReservation(props: {
  readonly l: LibellesAchat;
  readonly reservation: reservation.Reservation;
  readonly recuMs: number;
}) {
  const { l } = props;
  const etat = useMinuteur(props.reservation, props.recuMs);
  const aDire = etat && !etat.suspendu ? annonce(l, etat.resteS) : null;
  const suspendu = etat?.suspendu ?? false;

  useEffect(() => {
    if (aDire) AccessibilityInfo.announceForAccessibility(aDire);
  }, [aDire]);
  useEffect(() => {
    if (suspendu) AccessibilityInfo.announceForAccessibility(l.suspendu);
  }, [suspendu, l.suspendu]);

  if (!etat) return null;
  const texte = etat.suspendu ? l.suspendu : l.reserve.replace('{temps}', etat.texte);
  return (
    <View
      style={[styles.pastille, etat.urgent && styles.urgent, etat.suspendu && styles.suspendu]}
      accessibilityRole="timer"
      accessibilityLabel={texte}
    >
      <Text style={styles.icone} importantForAccessibility="no">
        {etat.suspendu ? '⏸' : '⏱'}
      </Text>
      <Text style={styles.texte}>{texte}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pastille: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RAYONS.pilule,
    backgroundColor: PALETTE.fondBandeau,
  },
  urgent: { backgroundColor: AMBRE },
  suspendu: { backgroundColor: PALETTE.bordure },
  icone: { fontSize: 14 },
  texte: { fontSize: 15, fontWeight: '600', color: PALETTE.texte, fontVariant: ['tabular-nums'] },
});
