/**
 * Le bandeau « compte désactivé » — F0.11, design §3 « Bandeau »
 *
 * **Non refermable** (D-12) : une vendeuse désactivée qui l'aurait fermé ne
 * comprendrait plus pourquoi sa boutique n'a plus de visites. **Il se tait
 * devant le bandeau hors ligne**, qui prime : ce composant ne rend rien hors
 * ligne, et réapparaît au retour du réseau.
 *
 * Trois variantes, décidées par `bannerOf` *(pur, testé)* :
 *   · désactivé → « Réactiver », sur place ;
 *   · suppression prévue → « Annuler » ouvre D (D-14 : on n'annule pas sans
 *     voir la date) ;
 *   · suspendu → aucune action.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, MIN_TAP_TARGET, SPACING, TYPOGRAPHY } from '@jp/ui';
import { ACCOUNT_LABELS, bannerOf, deletionDate, fill, LABELS } from '@jp/identite';

import { PALETTE } from '../../../composants/theme.js';
import { useContexteCompte } from '../contexte.js';

export function BandeauCompte({ surAnnuler }: { readonly surAnnuler: () => void }) {
  const { compte, language } = useContexteCompte();
  const { state } = compte;
  const variante = bannerOf(state.account);
  if (variante === null || state.offline) return null;
  const t = ACCOUNT_LABELS[language];
  const enCours = state.pending === 'reactivate';

  const texte =
    variante === 'deletion' && state.account?.suppressionPrevueLe
      ? fill(t.accountBannerDeletion, {
          date: deletionDate(language, state.account.suppressionPrevueLe),
        })
      : variante === 'suspended'
        ? t.accountBannerSuspended
        : t.accountBannerDeactivated;

  const action =
    variante === 'deactivated'
      ? { libelle: t.accountBannerReactivate, surAppui: () => void compte.reactivate() }
      : variante === 'deletion'
        ? { libelle: t.accountBannerCancel, surAppui: surAnnuler }
        : null;

  return (
    <View
      style={[styles.bandeau, variante === 'deletion' && styles.bordDanger]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.texte}>{texte}</Text>
      {action ? (
        <Pressable
          onPress={enCours ? undefined : action.surAppui}
          accessibilityRole="button"
          accessibilityState={{ disabled: enCours, busy: enCours }}
          style={styles.action}
        >
          <Text style={enCours ? styles.attente : styles.actionTexte}>
            {enCours ? LABELS[language].waiting : action.libelle}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bandeau: {
    minHeight: MIN_TAP_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.s,
    paddingVertical: SPACING.s,
    paddingLeft: SPACING.m,
    borderLeftWidth: 4,
    borderLeftColor: PALETTE.texteSecondaire,
    backgroundColor: COLORS.backgroundSecondary,
  },
  bordDanger: { borderLeftColor: COLORS.danger },
  // Une ou deux lignes, jamais tronqué : en malgache, le texte passe à la
  // ligne AVANT que l'action ne rétrécisse.
  texte: {
    flex: 1,
    fontSize: TYPOGRAPHY.body.size,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    color: PALETTE.texte,
  },
  action: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    justifyContent: 'center',
    paddingRight: SPACING.m,
  },
  actionTexte: {
    fontSize: TYPOGRAPHY.body.size,
    fontWeight: '700',
    color: PALETTE.action,
    textDecorationLine: 'underline',
  },
  attente: { fontSize: TYPOGRAPHY.body.size, color: PALETTE.texteSecondaire },
});
