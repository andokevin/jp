/**
 * Le compte : désactivation, suppression, anonymisation — F0.11
 *
 * Spec : `docs/specs/F0.11-suppression-compte.md`. Les requêtes sont dans
 * `repository.ts` › `depotCompte`, en SQL écrit à la main (voir l'en-tête de
 * la section).
 *
 * **Le déroulé d'une suppression** :
 *   1. `demanderSuppression` — mot confirmé, blocages vérifiés, compte
 *      désactivé et daté. La fenêtre de confiance (R-C17) est exigée par la
 *      route, avant l'appel.
 *   2. Trente jours passent. Se connecter puis `annulerSuppression` (ou
 *      `reactiver`) arrête tout.
 *   3. `anonymiserEchus` — chaque nuit, pour chaque compte échu : une
 *      transaction, la ligne verrouillée, les blocages RE-vérifiés (une
 *      commande a pu naître), puis l'anonymisation ou le report.
 */
import { account } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { depotCompte as depot, type LigneCompte } from './repository.js';
import { ERREURS } from './erreurs.js';
import { erreurs as erreursPlateforme } from '../../plateforme/erreurs.js';
import { journaliser } from '../../plateforme/audit.js';
import { journal, mesures } from '../../observabilite/index.js';

/** Les statuts qu'une vue publique affiche. Les vues à venir filtrent par eux (spec §8). */
export const STATUTS_VISIBLES = ['active'] as const;

export const ACTIONS_COMPTE = {
  desactive: 'compte.desactive',
  reactive: 'compte.reactive',
  suppressionDemandee: 'compte.suppression.demandee',
  suppressionAnnulee: 'compte.suppression.annulee',
  supprime: 'compte.supprime',
} as const;

const JOUR_MS = 24 * 3_600_000;

type Tx = Parameters<typeof depot.lire>[0];

async function blocages(db: Tx, userId: string): Promise<account.Blocker[]> {
  const [achats, ventes] = await Promise.all([
    depot.commandesAchatEnCours(db, userId),
    depot.commandesVenteEnCours(db, userId),
  ]);
  const liste: account.Blocker[] = [];
  if (achats.length > 0) {
    liste.push({
      code: 'COMMANDE_EN_COURS_ACHAT',
      nombre: achats.length,
      // Le lien ouvre LA commande quand il n'y en a qu'une, la liste sinon.
      commandeId: achats.length === 1 ? achats[0]! : null,
    });
  }
  if (ventes > 0) liste.push({ code: 'COMMANDE_EN_COURS_VENTE', nombre: ventes, commandeId: null });
  return liste;
}

/** L'erreur 409, avec ses blocages pour que l'écran n'ait pas à relire l'état. */
export class SuppressionBloquee extends Error {
  override readonly name = 'SuppressionBloquee';
  constructor(readonly blocages: account.Blocker[]) {
    super('suppression bloquée');
  }
}

function exigerCompte(ligne: LigneCompte | null): LigneCompte {
  // Un compte supprimé n'a plus de session : arriver ici sans ligne vivante
  // est une identité périmée, pas un cas métier.
  if (!ligne || ligne.status === 'deleted') throw erreursPlateforme.nonAuthentifie();
  return ligne;
}

async function etat(
  db: PrismaClient,
  userId: string,
  maintenant: Date,
): Promise<account.AccountStatusResponse> {
  const ligne = exigerCompte(await depot.lire(db, userId));
  const [consequences, liste] = await Promise.all([
    depot.consequences(db, userId),
    blocages(db, userId),
  ]);
  const prevue = ligne.deletion_requested_at
    ? new Date(ligne.deletion_requested_at.getTime() + account.DELETION_DELAY_DAYS * JOUR_MS)
    : null;
  return {
    statut: ligne.status as account.AccountStatus,
    suppressionPrevueLe: prevue?.toISOString() ?? null,
    suppressionReportee: prevue !== null && prevue <= maintenant && liste.length > 0,
    consequences,
    blocages: liste,
  };
}

export interface DependancesCompte {
  readonly maintenant?: () => Date;
}

const horloge = (d?: DependancesCompte) => (d?.maintenant ?? (() => new Date()))();

export const compte = {
  /** `GET /moi/compte` — état, conséquences chiffrées, blocages. */
  etat(db: PrismaClient, userId: string, d?: DependancesCompte) {
    return etat(db, userId, horloge(d));
  },

  /** `POST /moi/desactivation` — idempotent : désactiver un compte désactivé ne change rien. */
  async desactiver(db: PrismaClient, userId: string, d?: DependancesCompte) {
    const maintenant = horloge(d);
    const ligne = exigerCompte(await depot.lire(db, userId));
    if (ligne.status === 'suspended') throw ERREURS.COMPTE_SUSPENDU();
    if (ligne.status === 'active') {
      await depot.desactiver(db, userId, maintenant);
      await journaliser(db, {
        action: ACTIONS_COMPTE.desactive,
        cibleType: 'app_user',
        targetId: userId,
      });
    }
    return etat(db, userId, maintenant);
  },

  /** `POST /moi/reactivation` — la personne revient ; une suppression programmée tombe avec. */
  async reactiver(db: PrismaClient, userId: string, d?: DependancesCompte) {
    const maintenant = horloge(d);
    const ligne = exigerCompte(await depot.lire(db, userId));
    // La suspension est une décision de la plateforme : on ne se la lève pas soi-même.
    if (ligne.status === 'suspended') throw ERREURS.COMPTE_SUSPENDU();
    if (ligne.status === 'deactivated') {
      await depot.reactiver(db, userId);
      await journaliser(db, {
        action: ACTIONS_COMPTE.reactive,
        cibleType: 'app_user',
        targetId: userId,
      });
    }
    return etat(db, userId, maintenant);
  },

  /**
   * `POST /moi/suppression` — idempotent : une seconde demande rend la même
   * échéance, elle ne la repousse pas.
   */
  async demanderSuppression(
    db: PrismaClient,
    userId: string,
    corps: account.DeletionRequest,
    d?: DependancesCompte,
  ) {
    const maintenant = horloge(d);
    if (!account.confirmationValide(corps.confirmation)) throw ERREURS.CONFIRMATION_INVALIDE();
    const ligne = exigerCompte(await depot.lire(db, userId));
    if (ligne.deletion_requested_at) return etat(db, userId, maintenant);

    const liste = await blocages(db, userId);
    if (liste.length > 0) throw new SuppressionBloquee(liste);

    await depot.programmerSuppression(db, userId, maintenant);
    await journaliser(db, {
      action: ACTIONS_COMPTE.suppressionDemandee,
      cibleType: 'app_user',
      targetId: userId,
    });
    mesures.compter('compte.suppression.demandee');
    return etat(db, userId, maintenant);
  },

  /** `DELETE /moi/suppression` — annuler dans les trente jours. */
  async annulerSuppression(db: PrismaClient, userId: string, d?: DependancesCompte) {
    const maintenant = horloge(d);
    const ligne = exigerCompte(await depot.lire(db, userId));
    if (!ligne.deletion_requested_at) throw ERREURS.SUPPRESSION_ABSENTE();
    await depot.annulerSuppression(db, userId);
    await journaliser(db, {
      action: ACTIONS_COMPTE.suppressionAnnulee,
      cibleType: 'app_user',
      targetId: userId,
    });
    mesures.compter('compte.suppression.annulee');
    return etat(db, userId, maintenant);
  },

  /**
   * Le balayage (file `suppression-compte`, chaque nuit).
   *
   * **Une transaction par compte** : un compte en échec ne bloque pas les
   * autres, et un processus tué au milieu laisse chaque compte soit intact,
   * soit entièrement anonymisé — jamais à moitié.
   *
   * **Idempotent** : un compte déjà anonymisé n'a plus de
   * `deletion_requested_at`, il ne sort plus de `echus`.
   */
  async anonymiserEchus(
    db: PrismaClient,
    maintenant: Date,
  ): Promise<{ anonymises: number; reportes: number }> {
    const avant = new Date(maintenant.getTime() - account.DELETION_DELAY_DAYS * JOUR_MS);
    let anonymises = 0;
    let reportes = 0;
    const echus: string[] = [];
    // Toutes les pages, par curseur : un compte reporté ne cache pas les suivants.
    for (let curseur: { le: Date; id: string } | null = null; ;) {
      const page = await depot.echus(db, avant, curseur);
      echus.push(...page.map((p) => p.id));
      if (page.length < 100) break;
      curseur = page[page.length - 1]!;
    }
    for (const userId of echus) {
      try {
        const issue = await db.$transaction(async (tx) => {
          const ligne = await depot.lireVerrouille(tx, userId);
          // Annulée entre la liste et le verrou : rien à faire.
          if (!ligne?.deletion_requested_at || ligne.deletion_requested_at > avant)
            return 'annulee';
          // Second contrôle : une commande a pu naître pendant les trente jours.
          if ((await blocages(tx, userId)).length > 0) return 'reportee';
          await depot.anonymiser(tx, userId, ligne.email, maintenant);
          return 'anonymisee';
        });
        if (issue === 'anonymisee') {
          anonymises += 1;
          // Après COMMIT : l'identifiant seul, il ne désigne plus personne.
          await journaliser(db, {
            action: ACTIONS_COMPTE.supprime,
            cibleType: 'app_user',
            targetId: userId,
          });
        } else if (issue === 'reportee') reportes += 1;
      } catch (e) {
        journal('error', 'compte: anonymisation en échec', {
          userId,
          erreur: e instanceof Error ? e.message : 'inconnue',
        });
      }
    }
    if (anonymises > 0) mesures.compter('compte.supprime', anonymises);
    if (reportes > 0) mesures.compter('compte.suppression.reportee', reportes);
    return { anonymises, reportes };
  },
};
