/**
 * Le profil acheteur — F0.5, spec §4 et §5
 *
 * `GET /moi/profil` lit, `PUT /moi/profil` **remplace**. La façade
 * `profilAcheteur` est aussi la porte des futurs lecteurs — le fil « Pour toi »,
 * le filtre par taille, la feuille « Je prends » *(spec §7)* : ils liront ici,
 * jamais la table directement.
 *
 * **`versContrat` et `versLigne` sont le seul endroit où la forme du contrat
 * (clés françaises, budget en objet, mesures groupées) rencontre la ligne de
 * `buyer_profile`.** Une seconde traduction finirait par ne plus dire la même
 * chose que la première.
 */
import { profile } from '@jp/contracts';
import type { PrismaClient, Prisma } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { journaliser } from '../../plateforme/audit.js';

/** Les colonnes que le contrat expose — et rien de plus. */
const SELECT_PROFIL = {
  topSize: true,
  bottomSize: true,
  shoeSize: true,
  morphology: true,
  budgetMin: true,
  budgetMax: true,
  styles: true,
  colors: true,
  chestCm: true,
  waistCm: true,
  hipCm: true,
  clothingPreferences: true,
} as const satisfies Prisma.BuyerProfileSelect;

type LigneProfil = Prisma.BuyerProfileGetPayload<{ select: typeof SELECT_PROFIL }>;

/**
 * Ligne → contrat. Pas de ligne = profil vide : une ligne n'est créée qu'au
 * premier enregistrement *(spec §4)*, et « jamais rempli » n'est pas une erreur.
 *
 * Les valeurs lues sont **re-filtrées** par le schéma : la base les garantit
 * déjà par ses `CHECK`, mais une colonne ajoutée à la main sans contrainte ne
 * doit pas pouvoir faire sortir une valeur que le contrat ne connaît pas.
 */
export function versContrat(ligne: LigneProfil | null): profile.BuyerProfile {
  if (ligne === null) return profile.EMPTY_PROFILE;
  return profile.BuyerProfileSchema.parse({
    tailleHaut: ligne.topSize,
    tailleBas: ligne.bottomSize,
    pointure: ligne.shoeSize,
    morphologie: ligne.morphology,
    budget:
      ligne.budgetMin !== null && ligne.budgetMax !== null
        ? { min: ligne.budgetMin, max: ligne.budgetMax }
        : null,
    styles: ligne.styles,
    couleurs: ligne.colors,
    mesures: { poitrine: ligne.chestCm, taille: ligne.waistCm, hanches: ligne.hipCm },
    categories: ligne.clothingPreferences,
  });
}

/** Contrat → ligne. Le formulaire est entier : chaque colonne est écrite. */
export function versLigne(p: profile.BuyerProfile): LigneProfil {
  return {
    topSize: p.tailleHaut,
    bottomSize: p.tailleBas,
    shoeSize: p.pointure,
    morphology: p.morphologie,
    budgetMin: p.budget?.min ?? null,
    budgetMax: p.budget?.max ?? null,
    styles: [...p.styles],
    colors: [...p.couleurs],
    chestCm: p.mesures.poitrine,
    waistCm: p.mesures.taille,
    hipCm: p.mesures.hanches,
    clothingPreferences: [...p.categories],
  };
}

interface LigneCompte {
  readonly status: string;
  readonly first_name: string | null;
  readonly photo_url: string | null;
}

function reponse(compte: LigneCompte, ligne: LigneProfil | null): profile.BuyerProfileResponse {
  return { prenom: compte.first_name, photoUrl: compte.photo_url, profil: versContrat(ligne) };
}

/** Un compte supprimé n'a plus de session : y arriver est une identité périmée. */
function exigerVivant(compte: LigneCompte | undefined): LigneCompte {
  if (!compte || compte.status === 'deleted') throw erreurs.nonAuthentifie();
  return compte;
}

export const profilAcheteur = {
  /** `GET /moi/profil` — le profil, prénom et photo compris (lecture seule pour eux). */
  async lire(db: PrismaClient, userId: string): Promise<profile.BuyerProfileResponse> {
    const [comptes, ligne] = await Promise.all([
      db.$queryRaw<LigneCompte[]>`
        SELECT status::text AS status, first_name, photo_url
          FROM app_user WHERE id = ${userId}::uuid`,
      db.buyerProfile.findUnique({ where: { userId }, select: SELECT_PROFIL }),
    ]);
    return reponse(exigerVivant(comptes[0]), ligne);
  },

  /**
   * `PUT /moi/profil` — remplace le profil entier.
   *
   * **Le statut du compte est relu sous verrou partagé (`FOR SHARE`)** dans la
   * même transaction que l'écriture. Sans lui, un `PUT` parti juste avant
   * l'anonymisation de nuit *(F0.11)* recréerait mesures et morphologie sur un
   * compte qui vient d'être effacé : le verrou fait attendre l'un derrière
   * l'autre, et la relecture voit « supprimé ».
   *
   * Idempotent par nature : renvoyer le même formulaire écrit la même ligne.
   */
  async remplacer(
    db: PrismaClient,
    userId: string,
    p: profile.BuyerProfile,
  ): Promise<profile.BuyerProfileResponse> {
    const donnees = versLigne(p);
    const resultat = await db.$transaction(async (tx) => {
      const comptes = await tx.$queryRaw<LigneCompte[]>`
        SELECT status::text AS status, first_name, photo_url
          FROM app_user WHERE id = ${userId}::uuid FOR SHARE`;
      const compte = exigerVivant(comptes[0]);
      const ligne = await tx.buyerProfile.upsert({
        where: { userId },
        create: { userId, ...donnees },
        update: donnees,
        select: SELECT_PROFIL,
      });
      return reponse(compte, ligne);
    });
    // Ni les tailles ni les mesures dans le journal : seulement le fait. Ce
    // sont des données qu'on n'écrit pas là où d'autres les liraient.
    await journaliser(db, {
      action: 'profil_acheteur.remplace',
      cibleType: 'buyer_profile',
      targetId: userId,
    });
    return resultat;
  },
};
