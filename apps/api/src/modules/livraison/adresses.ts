/**
 * Livraison — le carnet d'adresses (F3.3)
 *
 * Spec : docs/specs/F3.3-adresses.md. Chaque fonction prend le compte de la
 * requête : **une adresse n'est lue, modifiée ou supprimée que par son
 * titulaire** (RD-5). Celle d'un autre compte, comme une adresse supprimée,
 * répond 404 — on ne dit pas qu'elle existe.
 */
import { address as contrat } from '@jp/contracts';
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { estUuid } from '../../plateforme/uuid.js';
import { ERREURS } from './erreurs.js';

type Ligne = {
  id: string;
  libelle: string;
  quartier: string;
  reperes: string | null;
  telephoneDestinataire: string | null;
  creeLe: Date;
};

const CHAMPS = {
  id: true,
  libelle: true,
  quartier: true,
  reperes: true,
  telephoneDestinataire: true,
  creeLe: true,
} as const;

const vue = (l: Ligne): contrat.Address => ({
  id: l.id,
  label: l.libelle,
  neighborhood: l.quartier,
  landmarks: l.reperes,
  recipientPhone: l.telephoneDestinataire,
  createdAt: l.creeLe.toISOString(),
});

/** Le verrou tenu le temps de compter et d'insérer (D3). */
const OPTIONS_TX = { maxWait: 5_000, timeout: 10_000 } as const;

/** D1 — les vivantes, les plus récentes d'abord (index `address_carnet_idx`). */
export async function lister(db: PrismaClient, userId: string): Promise<contrat.AddressBook> {
  const lignes = await db.address.findMany({
    where: { userId, supprimeeLe: null },
    orderBy: [{ creeLe: 'desc' }, { id: 'desc' }],
    select: CHAMPS,
  });
  return { items: lignes.map(vue), max: contrat.ADDRESS_MAX };
}

/**
 * RD-2, D3 — le compte est verrouillé (`FOR UPDATE` sur `app_user`) avant de
 * compter : deux ajouts simultanés à neuf attendent l'un l'autre, le second
 * compte dix et reçoit 409.
 */
export async function creer(
  db: PrismaClient,
  userId: string,
  saisie: contrat.AddressInputParsed,
): Promise<contrat.Address> {
  return db.$transaction(async (tx) => {
    await verrouillerCompte(tx, userId);
    const n = await tx.address.count({ where: { userId, supprimeeLe: null } });
    if (n >= contrat.ADDRESS_MAX) throw ERREURS.ADRESSES_TROP_NOMBREUSES(contrat.ADDRESS_MAX);
    const l = await tx.address.create({
      data: {
        userId,
        libelle: saisie.label,
        quartier: saisie.neighborhood,
        reperes: saisie.landmarks ?? null,
        telephoneDestinataire: saisie.recipientPhone ?? null,
      },
      select: CHAMPS,
    });
    return vue(l);
  }, OPTIONS_TX);
}

/** RD-4 — modifie l'adresse du carnet ; une commande passée l'aura figée (F3.7). */
export async function modifier(
  db: PrismaClient,
  userId: string,
  id: string,
  patch: contrat.AddressPatchParsed,
): Promise<contrat.Address> {
  if (!estUuid(id)) throw erreurs.introuvable();
  const data: Prisma.AddressUpdateManyMutationInput = {};
  if (patch.label !== undefined) data.libelle = patch.label;
  if (patch.neighborhood !== undefined) data.quartier = patch.neighborhood;
  if (patch.landmarks !== undefined) data.reperes = patch.landmarks;
  if (patch.recipientPhone !== undefined) data.telephoneDestinataire = patch.recipientPhone;
  // `updateMany` garde les conditions du titulaire et de la vie de la ligne
  // DANS l'écriture : l'adresse d'un autre, une supprimée — même entre-temps —
  // laissent 0 ligne touchée, donc 404 ; rien n'est ressuscité.
  const r = await db.address.updateMany({
    where: { id, userId, supprimeeLe: null },
    data,
  });
  if (r.count === 0) throw erreurs.introuvable();
  const l = await db.address.findUniqueOrThrow({ where: { id }, select: CHAMPS });
  return vue(l);
}

/**
 * RD-3 — masquer, pas effacer : une commande qui la cite la garde lisible.
 * Rejouable : une adresse du compte déjà supprimée répond comme la première
 * fois (204), sans rien réécrire.
 */
export async function supprimer(db: PrismaClient, userId: string, id: string): Promise<void> {
  if (!estUuid(id)) throw erreurs.introuvable();
  const l = await db.address.findFirst({ where: { id, userId }, select: { supprimeeLe: true } });
  if (!l) throw erreurs.introuvable();
  if (l.supprimeeLe) return;
  await db.address.updateMany({
    where: { id, userId, supprimeeLe: null },
    data: { supprimeeLe: new Date() },
  });
}

async function verrouillerCompte(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM app_user WHERE id = ${userId}::uuid FOR UPDATE`;
}
