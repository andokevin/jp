/**
 * Les sept primitives partagées — S7.2
 *
 * **Ce sont des DESCRIPTIONS, pas des composants.** Elles décrivent le
 * comportement attendu et les valeurs à respecter ; `apps/mobile` les rendra
 * en React Native, `apps/admin` et `apps/web` en HTML. Le comportement, lui,
 * est décidé ici, une fois.
 *
 * Pourquoi pas des composants React partagés : React Native et le DOM n'ont
 * ni les mêmes éléments ni les mêmes styles. Une couche d'abstraction qui
 * prétendrait unifier les deux coûterait plus qu'elle ne rapporte à cette
 * taille de projet. On partage les **décisions**, pas le rendu.
 */
import { format, type Ariary } from '@jp/money';
import { translate, type Language } from '@jp/i18n';
import { MIN_TAP_TARGET, COLORS, SPACING, RADIUS, TYPOGRAPHY } from './tokens.js';

// ── 1. Le bouton principal ───────────────────────────────────────────────────

/**
 * **Toujours pleine width, toujours ancré en bottom.** Une main qui tient un
 * téléphone atteint le bottom de l'écran ; le top demande de changer de prise.
 * Un seul par écran : deux actions principales, c'est aucune.
 */
export const PRIMARY_BUTTON = {
  height: MIN_TAP_TARGET,
  width: '100%',
  radius: RADIUS.medium,
  background: COLORS.action,
  backgroundPressed: COLORS.actionPressed,
  text: COLORS.textInverse,
  typography: TYPOGRAPHY.body,
  anchor: 'bottom',
  /** Empêche le double envoi : le bouton se désactive dès le premier appui. */
  disabledWhileSubmitting: true,
} as const;

// ── 2. Le prix ───────────────────────────────────────────────────────────────

/**
 * Un amount s'affiche par `@jp/money`, jamais par une concaténation locale.
 * `PrixAriary` porte en plus la règle d'affichage : la color du amount
 * n'est **pas** celle de l'action, pour qu'un prix ne se touche pas.
 */
export function ariaryPrice(amount: Ariary, language: Language = 'fr') {
  return {
    text: format(amount, language),
    color: COLORS.amount,
    typography: TYPOGRAPHY.body,
  };
}

// ── 3. L'image progressive ───────────────────────────────────────────────────

/**
 * **Toujours un placeholder basse résolution d'abord.** Sur un réseau lent, une
 * grille de vignettes sans placeholder donne un écran gris pendant dix secondes,
 * et l'utilisatrice croit que l'application est cassée.
 *
 * En mode économie de données, on ne charge PAS la version pleine : le
 * placeholder suffit tant que personne n'a touché l'image.
 */
export function progressiveImage(params: {
  readonly url: string;
  readonly placeholder: string;
  readonly dataSaver: boolean;
}) {
  return {
    show: params.dataSaver ? params.placeholder : params.url,
    placeholder: params.placeholder,
    loadFullResolution: !params.dataSaver,
    backgroundWhileLoading: COLORS.backgroundSecondary,
  };
}

// ── 4. L'état vide ───────────────────────────────────────────────────────────

/**
 * Un écran vide dit ce qui manque **et ce qu'on peut faire**. « Aucun
 * résultat » tout seul est un cul-de-sac.
 */
export function emptyState(params: {
  readonly language: Language;
  readonly action?: { readonly label: string; readonly target: string };
}) {
  return {
    message: translate('state.empty', params.language),
    action: params.action ?? null,
    spacing: SPACING.xl,
  };
}

// ── 5. Le minuteur de réservation ────────────────────────────────────────────

/**
 * Le compte à rebours d'une réservation.
 *
 * **Il ne ment jamais** *(RB9)*. Il affiche le temps réellement restant,
 * calculé depuis l'échéance rendue par le serveur — jamais une durée décidée
 * côté client, qui dériverait avec l'horloge du téléphone.
 */
export function reservationTimer(expiresAt: Date, now = new Date()) {
  const remainingMs = Math.max(0, expiresAt.getTime() - now.getTime());
  const remainingS = Math.ceil(remainingMs / 1000);
  return {
    remainingS,
    expired: remainingS === 0,
    /** Passe en rouge dans la dernière minute : c'est là que ça compte. */
    color: remainingS <= 60 ? COLORS.danger : COLORS.textSecondary,
    label: `${Math.floor(remainingS / 60)}:${String(remainingS % 60).padStart(2, '0')}`,
  };
}

// ── 6. Le badge ──────────────────────────────────────────────────────────────

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'identity';

/** Statut de commande, badge « vendeur vérifié », étiquette d'événement. */
export function badge(tone: BadgeTone, text: string) {
  const backgrounds: Record<BadgeTone, string> = {
    neutral: COLORS.backgroundSecondary,
    success: COLORS.success,
    warning: COLORS.warning,
    danger: COLORS.danger,
    // `R-Z2` — le violet porte ce qui PROUVE. Sans ce ton, le badge vérifié
    // aurait été rendu en `success`, donc vert, et se serait confondu avec un
    // statut « payée ».
    identity: COLORS.identity,
  };
  return {
    text,
    background: backgrounds[tone],
    textColor: tone === 'neutral' ? COLORS.text : COLORS.textInverse,
    radius: RADIUS.round,
    typography: TYPOGRAPHY.small,
  };
}

/** Les trois tailles du badge vérifié — spec F0.7, fonctionnel §2. */
export type VerifiedBadgeSize = 'small' | 'medium' | 'large';

const VERIFIED_BADGE_SIZES = {
  // Ligne de liste, vignette de direct, panier.
  small: { typography: TYPOGRAPHY.small, iconSize: 14, paddingH: SPACING.xs },
  // Fiche produit, écran de paiement, facture.
  medium: { typography: TYPOGRAPHY.small, iconSize: 16, paddingH: SPACING.s },
  // En-tête de vitrine.
  large: { typography: TYPOGRAPHY.body, iconSize: 20, paddingH: SPACING.m },
} as const;

/**
 * Le badge « Boutique vérifiée » — F0.7.
 *
 * **Le ton n'est pas un paramètre.** `badge()` laisse choisir la couleur ; ici
 * elle est fixée à `identity`, pour qu'aucun des huit emplacements ne puisse
 * rendre le badge en framboise ou en vert *(`R-Z2`)*. Le texte non plus : il
 * vient des libellés, dans la langue de l'écran.
 *
 * **La zone touchable fait la cible minimale** même quand la pastille est
 * plus petite : un appui ouvre la feuille explicative, et un badge de 18 px
 * de haut sur une ligne de liste ne se vise pas au doigt. Le rendu étend la
 * zone sensible sans agrandir la pastille.
 */
export function verifiedBadge(size: VerifiedBadgeSize, text: string) {
  const dimensions = VERIFIED_BADGE_SIZES[size];
  return {
    ...badge('identity', text),
    typography: dimensions.typography,
    icon: 'shield-check',
    iconSize: dimensions.iconSize,
    paddingH: dimensions.paddingH,
    minTouchTarget: MIN_TAP_TARGET,
    /** Un appui ouvre la feuille sur place — fonctionnel RG-6. */
    onPress: 'open-explanation-sheet',
  } as const;
}

/**
 * Le pictogramme du badge vérifié — un bouclier coché, en tracé seul.
 *
 * **Une donnée, pas un composant** : `apps/mobile` le dessine avec
 * `react-native-svg`, `apps/web` avec un `<svg>` du DOM. Les deux lisent les
 * mêmes chemins, sinon le badge aurait deux dessins selon l'écran.
 */
export const SHIELD_CHECK_ICON = {
  viewBox: '0 0 24 24',
  strokeWidth: 2.25,
  paths: [
    'M12 2.5 4.5 5.4v5.7c0 4.7 3.1 8.6 7.5 10.4 4.4-1.8 7.5-5.7 7.5-10.4V5.4L12 2.5Z',
    'm8.6 12.1 2.4 2.4 4.4-4.6',
  ],
} as const;

// ── 7. La ligne de liste ─────────────────────────────────────────────────────

/**
 * Une ligne touchable. **Sa height ne descend jamais sous la target tactile
 * minimale**, même quand le contenu tiendrait dans moins.
 */
export function listRow(params: { readonly touchable: boolean }) {
  return {
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: SPACING.m,
    paddingVertical: SPACING.s,
    separator: COLORS.border,
    touchable: params.touchable,
  };
}

export const PRIMITIVES = [
  'PrimaryButton',
  'AriaryPrice',
  'ProgressiveImage',
  'EmptyState',
  'ReservationTimer',
  'Badge',
  'ListRow',
] as const;
