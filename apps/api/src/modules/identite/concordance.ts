/**
 * F0.3 (RR-3) — la règle de concordance, pure : des déclarations et un
 * historique en entrée, un score et les points comparés en sortie. Aucune
 * base ici ; la lecture de l'historique est dans `recuperation.ts`.
 */

export interface Declarations {
  readonly firstName: string;
  readonly lastOrder?: string | undefined;
  readonly amount?: number | undefined;
  readonly phone?: string | undefined;
}

/** Ce que le compte a réellement vécu. Vide pour une adresse sans compte. */
export interface Historique {
  readonly firstName: string | null;
  /**
   * Les téléphones de ses adresses de LIVRAISON. Pas celui du compte : celui
   * d'une vendeuse est affiché sur sa boutique — ce ne serait pas une preuve
   * (défaut trouvé en revue).
   */
  readonly phones: readonly string[];
  /** Les 3 dernières commandes : noms d'articles et total. */
  readonly orders: readonly { readonly articles: readonly string[]; readonly total: number }[];
}

export interface Points {
  readonly firstName: boolean;
  readonly phone: boolean;
  readonly lastOrder: boolean;
  readonly amount: boolean;
}

export interface Verdict {
  readonly score: number;
  readonly points: Points;
  readonly accepted: boolean;
}

export const POIDS = { firstName: 1, phone: 2, lastOrder: 2, amount: 1 } as const;
export const SEUIL = 4;

/** Sans casse ni accents : « Hanta », « hanta », « Hantà » sont le même prénom. */
export function normaliser(texte: string): string {
  return texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/**
 * Les mots qui ne désignent rien : ils sont dans tous les noms d'articles, ou
 * dans aucun. Sans cette liste, « pour avec les » gagnerait des points.
 */
export const MOTS_VIDES: ReadonlySet<string> = new Set([
  'les',
  'des',
  'une',
  'pour',
  'avec',
  'sans',
  'sur',
  'dans',
  'par',
  'aux',
  'est',
  'que',
  'qui',
  'mon',
  'mes',
  'son',
  'ses',
  'tres',
  'plus',
  'the',
  'and',
  // malgache : « ary » (et), « ilay », « ireo », « amin », « sady », « misy », « tsy », « kely »
  'ary',
  'ilay',
  'ireo',
  'amin',
  'sady',
  'misy',
  'tsy',
  'kely',
]);

/** Les mots de 3 lettres ou plus, hors mots vides — « de », « pour » ne prouvent rien. */
export function mots(texte: string): ReadonlySet<string> {
  return new Set(
    normaliser(texte)
      .split(/[^a-z0-9]+/)
      .filter((m) => m.length >= 3 && !MOTS_VIDES.has(m)),
  );
}

/**
 * RR-3 — au plus 4 mots déclarés : une LISTE de mots (« robe jupe sac top
 * jean… ») finirait par toucher un article sans rien savoir (défaut bloquant
 * trouvé en revue).
 */
export const MAX_MOTS_COMMANDE = 4;

/**
 * Un numéro malgache sous une seule forme, `+261XXXXXXXXX` : « 034 12 345 67 »,
 * « 0341234567 », « 261341234567 » et « +261 34 12 345 67 » sont le même.
 */
export function normaliserTelephone(numero: string): string {
  const chiffres = numero.replace(/\D/g, '');
  if (chiffres.length === 10 && chiffres.startsWith('0')) return `+261${chiffres.slice(1)}`;
  return `+${chiffres}`;
}

/** RR-3 — le montant concorde à ±20 % d'un total réel. */
export const TOLERANCE_MONTANT = 0.2;

export function concordance(d: Declarations, h: Historique): Verdict {
  const declares = d.lastOrder ? mots(d.lastOrder) : new Set<string>();
  // La moitié au moins des mots déclarés, dans UN MÊME article : « robe
  // wax » concorde avec « Robe wax bleue », pas avec une robe d'une commande
  // et du wax d'une autre.
  const requis = Math.ceil(declares.size / 2);
  const telephone = d.phone === undefined ? null : normaliserTelephone(d.phone);
  const montant = d.amount;
  const points: Points = {
    firstName: h.firstName !== null && normaliser(d.firstName) === normaliser(h.firstName),
    phone: telephone !== null && h.phones.some((p) => normaliserTelephone(p) === telephone),
    lastOrder:
      declares.size > 0 &&
      declares.size <= MAX_MOTS_COMMANDE &&
      h.orders.some((o) =>
        o.articles.some((a) => [...mots(a)].filter((m) => declares.has(m)).length >= requis),
      ),
    amount:
      montant !== undefined &&
      h.orders.some((o) => Math.abs(o.total - montant) <= TOLERANCE_MONTANT * o.total),
  };
  const score = (Object.keys(POIDS) as (keyof Points)[]).reduce(
    (total, cle) => total + (points[cle] ? POIDS[cle] : 0),
    0,
  );
  // Au moins une PREUVE : le prénom et un montant rond se devinent ; un
  // téléphone de livraison ou un article réellement commandé, beaucoup moins.
  const preuve = points.phone || points.lastOrder;
  return { score, points, accepted: score >= SEUIL && preuve };
}
