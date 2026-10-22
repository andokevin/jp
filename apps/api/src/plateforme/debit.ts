/**
 * Limitation de débit — S3.6 · R-C11
 *
 * Trois compteurs indépendants, et il faut les trois :
 *
 *   · par IDENTITÉ  — empêche un compte de marteler une route
 *   · par ADRESSE   — empêche quelqu'un sans compte de le faire
 *   · par CIBLE     — empêche d'essayer mille adresses différentes depuis
 *                     mille adresses IP différentes (R-C7)
 *
 * Le troisième est le seul qui protège contre l'énumération de comptes : les
 * deux premiers laissent passer une attaque distribuée qui n'essaie chaque
 * adresse qu'une fois.
 *
 * **Le stockage est en mémoire pour l'instant.** Redis prendra le relais à
 * `S5` : le contrat ci-dessous ne changera pas, seul le magasin. Un compteur
 * en mémoire ne tient pas sur plusieurs instances — c'est acceptable tant
 * qu'il n'y en a qu'une, et le noter ici évite de le découvrir en production.
 */

export interface Verdict {
  readonly autorise: boolean;
  /** Secondes avant la prochaine tentative permise. */
  readonly attendreS: number;
  readonly restantes: number;
}

export interface MagasinDebit {
  incrementer(cle: string, fenetreMs: number): Promise<{ compte: number; expireDansMs: number }>;
  reinitialiser(cle: string): Promise<void>;
  /**
   * F0.14 (D1, D3) — fenêtre GLISSANTE, tout ou rien : vérifie chaque entrée
   * dans l'ordre, rend l'indice de la première refusée et son attente ; si
   * aucune ne l'est, enregistre l'instant dans toutes. Atomique.
   */
  consommer(
    entrees: readonly EntreeDebit[],
    maintenant: number,
  ): Promise<{ readonly refusee: number | null; readonly attendreMs: number }>;
}

/** Une clé et sa règle, telles que le magasin les voit. */
export interface EntreeDebit {
  readonly cle: string;
  readonly max: number;
  readonly fenetreMs: number;
}

/** Une règle nommée : le nom dit QUELLE barrière a refusé (`ip`, `jour`…). */
export interface RegleNommee {
  readonly nom: string;
  readonly cle: string;
  readonly regle: RegleDebit;
}

export interface VerdictNomme {
  readonly autorise: boolean;
  readonly attendreS: number;
  /** Le nom de la règle qui a refusé, `null` si tout est passé. */
  readonly refusePar: string | null;
}

/** Magasin en mémoire. Remplacé par Redis à `S5`. */
export class MagasinMemoire implements MagasinDebit {
  private readonly compteurs = new Map<string, { compte: number; expiresAt: number }>();

  async incrementer(cle: string, fenetreMs: number) {
    const maintenant = Date.now();
    const actuel = this.compteurs.get(cle);
    if (!actuel || actuel.expiresAt <= maintenant) {
      const neuf = { compte: 1, expiresAt: maintenant + fenetreMs };
      this.compteurs.set(cle, neuf);
      return { compte: 1, expireDansMs: fenetreMs };
    }
    actuel.compte += 1;
    return { compte: actuel.compte, expireDansMs: actuel.expiresAt - maintenant };
  }

  async reinitialiser(cle: string) {
    this.compteurs.delete(cle);
  }

  /**
   * F0.14 (D1) — les instants des demandes ACCEPTÉES, par clé, avec la
   * fenêtre (pour le nettoyage). Un tableau trié : on n'y ajoute que
   * `maintenant`, qui ne recule pas.
   */
  private readonly journaux = new Map<string, { fenetreMs: number; instants: number[] }>();

  async consommer(
    entrees: readonly EntreeDebit[],
    maintenant: number,
  ): Promise<{ readonly refusee: number | null; readonly attendreMs: number }> {
    // Phase 1 — vérifier, sans rien écrire. Une seule boucle synchrone : rien
    // ne s'intercale entre la vérification et l'enregistrement (pas d'await).
    const journaux = entrees.map((e) => this.purger(e, maintenant));
    for (let i = 0; i < entrees.length; i += 1) {
      const { max, fenetreMs } = entrees[i]!;
      const instants = journaux[i]!;
      if (instants.length >= max) {
        // Il faut voir sortir assez d'instants pour repasser SOUS le plafond :
        // le (n − max + 1)ᵉ plus ancien, d'indice n − max.
        const libere = instants[instants.length - max]! + fenetreMs;
        return { refusee: i, attendreMs: Math.max(0, libere - maintenant) };
      }
    }
    // Phase 2 — tout est passé : enregistrer partout.
    for (const instants of journaux) instants.push(maintenant);
    return { refusee: null, attendreMs: 0 };
  }

  /** Le journal de la clé, débarrassé des instants sortis de la fenêtre. */
  private purger(e: EntreeDebit, maintenant: number): number[] {
    const journal = this.journaux.get(e.cle) ?? { fenetreMs: e.fenetreMs, instants: [] };
    journal.fenetreMs = e.fenetreMs;
    const debut = maintenant - e.fenetreMs;
    let n = 0;
    while (n < journal.instants.length && journal.instants[n]! <= debut) n += 1;
    if (n > 0) journal.instants.splice(0, n);
    this.journaux.set(e.cle, journal);
    return journal.instants;
  }

  nettoyer(): number {
    const maintenant = Date.now();
    let retirees = 0;
    for (const [cle, v] of this.compteurs) {
      if (v.expiresAt <= maintenant) {
        this.compteurs.delete(cle);
        retirees++;
      }
    }
    for (const [cle, j] of this.journaux) {
      const dernier = j.instants[j.instants.length - 1];
      if (dernier === undefined || dernier <= maintenant - j.fenetreMs) {
        this.journaux.delete(cle);
        retirees++;
      }
    }
    return retirees;
  }
}

export interface RegleDebit {
  readonly max: number;
  readonly fenetreMs: number;
}

export class Limiteur {
  constructor(private readonly magasin: MagasinDebit = new MagasinMemoire()) {}

  async verifier(cle: string, regle: RegleDebit): Promise<Verdict> {
    const { compte, expireDansMs } = await this.magasin.incrementer(cle, regle.fenetreMs);
    return {
      autorise: compte <= regle.max,
      attendreS: Math.ceil(expireDansMs / 1000),
      restantes: Math.max(0, regle.max - compte),
    };
  }

  /**
   * F0.14 (D3) — plusieurs règles, tout ou rien, dans l'ordre donné : la
   * première qui refuse est rendue ; si aucune ne refuse, toutes enregistrent.
   */
  async consommer(
    regles: readonly RegleNommee[],
    maintenant: number = Date.now(),
  ): Promise<VerdictNomme> {
    const r = await this.magasin.consommer(
      // `max` au moins 1 : un plafond nul donnerait NaN ici et une erreur Lua
      // dans Redis. Le CHECK de `setting` l'interdit déjà ; ceci le rend
      // impossible quel que soit l'appelant.
      regles.map(({ cle, regle }) => ({
        cle,
        max: Math.max(1, regle.max),
        fenetreMs: regle.fenetreMs,
      })),
      maintenant,
    );
    if (r.refusee === null) return { autorise: true, attendreS: 0, refusePar: null };
    return {
      autorise: false,
      // Au moins une seconde : « réessayez dans 0 s » serait un refus sans
      // délai, exactement ce que R-C8 interdit.
      attendreS: Math.max(1, Math.ceil(r.attendreMs / 1000)),
      refusePar: regles[r.refusee]?.nom ?? null,
    };
  }

  /** Après une réussite, on remet le compteur à zéro : la personne est légitime. */
  async reussi(cle: string): Promise<void> {
    await this.magasin.reinitialiser(cle);
  }
}

/**
 * Les règles transverses. Les règles propres à l'authentification viennent des
 * paramètres (`otp_max_par_heure`), pas d'ici : elles doivent être ajustables
 * pendant le pilote sans déploiement *(R-O1)*.
 */
export const REGLES = {
  /** Défaut sur toute route d'écriture. */
  ecriture: { max: 60, fenetreMs: 60_000 },
  /** Défaut sur toute route de lecture. */
  lecture: { max: 300, fenetreMs: 60_000 },
} as const satisfies Record<string, RegleDebit>;

/**
 * La portée d'une adresse IP pour le plafond : l'adresse IPv4 entière, le
 * préfixe /64 en IPv6 — un opérateur attribue un /64 à UN abonné, qui peut en
 * tirer des milliards d'adresses ; compter par adresse ne bornerait rien.
 */
export function reseauIp(ip: string): string {
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (v4) return v4[1]!;
  if (!ip.includes(':')) return ip;
  const [tete = '', queue = ''] = ip.toLowerCase().split('::');
  const debut = tete ? tete.split(':') : [];
  const fin = queue ? queue.split(':') : [];
  const groupes = ip.includes('::')
    ? [...debut, ...Array<string>(Math.max(0, 8 - debut.length - fin.length)).fill('0'), ...fin]
    : debut;
  return `${groupes
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':')}::/64`;
}
