/**
 * F0.12 — « Personnes bloquées » (spec §6, qui tient lieu de design)
 *
 * Quatre états : chargement (du texte, pas de tourniquet : la liste arrive
 * vite, une animation clignoterait), vide, erreur avec « Réessayer », hors
 * ligne (la liste déjà chargée reste, « Débloquer » est désactivé).
 * Débloquer retire la ligne tout de suite ; la logique qui la remet à sa
 * place en cas d'échec est dans `@jp/identite` (`reduceBlockList`).
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, MIN_TAP_TARGET, SPACING, TYPOGRAPHY } from '@jp/ui';
import {
  BLOCK_LABELS,
  blockedName,
  blockedSince,
  canLoadMore,
  canUnblock,
  isEmpty,
  type ScreenLanguage,
  type UseBlockList,
} from '@jp/identite';

import { PageVerification } from '../../verification/composants/cadre.js';
import { Lien, MessageSous } from '../composants/blocs.js';

export function EcranBlocages(props: {
  readonly langue: ScreenLanguage;
  readonly liste: UseBlockList;
  readonly surRetour: () => void;
}) {
  const t = BLOCK_LABELS[props.langue];
  const { state } = props.liste;
  const actif = canUnblock(state);

  return (
    <PageVerification
      titre={t.title}
      horsLigne={state.offline}
      texteHorsLigne={t.offline}
      surRetour={props.surRetour}
    >
      <Text style={styles.explication}>{t.explanation}</Text>

      {state.status === 'loading' ? <Text style={styles.etat}>{t.loading}</Text> : null}

      {state.status === 'failed' ? (
        <View>
          <MessageSous texte={t.loadFailed} />
          <Lien texte={t.retry} role="button" surAppui={() => void props.liste.reload()} />
        </View>
      ) : null}

      {isEmpty(state) ? <Text style={styles.etat}>{t.empty}</Text> : null}

      {state.items.map((item) => {
        const nom = blockedName(item, t);
        return (
          <View key={item.userId} style={styles.ligne}>
            <View style={styles.identite}>
              <Text style={[styles.nom, item.deleted && styles.nomEfface]}>{nom}</Text>
              <Text style={styles.date}>{blockedSince(item.blockedAt, t)}</Text>
            </View>
            <Pressable
              onPress={() => void props.liste.unblock(item.userId)}
              disabled={!actif}
              accessibilityRole="button"
              // Le nom dans le libellé : dix boutons « Débloquer » lus à la
              // suite ne disent pas lequel est lequel.
              accessibilityLabel={`${t.unblock} — ${nom}`}
              accessibilityState={{ disabled: !actif }}
              hitSlop={8}
              style={styles.bouton}
            >
              <Text style={[styles.boutonTexte, !actif && styles.boutonEteint]}>{t.unblock}</Text>
            </Pressable>
          </View>
        );
      })}

      {state.notice === 'unblock-failed' ? <MessageSous texte={t.unblockFailed} /> : null}
      {state.notice === 'more-failed' ? <MessageSous texte={t.moreFailed} /> : null}

      {state.loadingMore ? <Text style={styles.etat}>{t.loading}</Text> : null}
      {canLoadMore(state) ? (
        <Lien texte={t.more} centre role="button" surAppui={() => void props.liste.loadMore()} />
      ) : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  explication: {
    fontSize: TYPOGRAPHY.body.size,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    color: COLORS.textSecondary,
    marginBottom: SPACING.m,
  },
  etat: {
    fontSize: TYPOGRAPHY.body.size,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    color: COLORS.textSecondary,
    marginTop: SPACING.m,
  },
  ligne: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.m,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: SPACING.s,
  },
  identite: { flex: 1, flexShrink: 1 },
  nom: {
    fontSize: TYPOGRAPHY.body.size,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    color: COLORS.text,
  },
  nomEfface: { color: COLORS.textSecondary },
  date: {
    fontSize: TYPOGRAPHY.small.size,
    lineHeight: TYPOGRAPHY.small.lineHeight,
    color: COLORS.textSecondary,
  },
  bouton: { minHeight: MIN_TAP_TARGET, minWidth: MIN_TAP_TARGET, justifyContent: 'center' },
  boutonTexte: {
    fontSize: TYPOGRAPHY.body.size,
    fontWeight: '600',
    color: COLORS.action,
    textDecorationLine: 'underline',
  },
  boutonEteint: { color: COLORS.textSecondary, textDecorationLine: 'none' },
});
