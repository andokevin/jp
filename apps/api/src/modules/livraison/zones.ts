/**
 * Livraison — zones de référence et tarifs de la boutique (F3.5)
 *
 * Spec : docs/specs/F3.5-frais-par-zone.md. **La boutique fixe ses frais**
 * (DP-04) ; JP fournit les zones et le calcul. Le calcul rend un montant, ou
 * « ne livre pas ici » — jamais un frais à découvrir au paiement (P4).
 */
import { shipping as contrat } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';

type LigneZone = { id: string; name: string; transit_days: number; is_fallback: boolean };

/** Le nom affiché : celui du contrat dans la langue de l'écran ; la base en repli. */
const nom = (z: { id: string; name: string }, langue: Language) =>
  contrat.nomZone(z.id, langue) ?? z.name;

/** Les quartiers tels qu'on les écrit (le contrat), pas leur forme normalisée. */
const quartiersAffiches = (id: string): string[] => [
  ...(contrat.ZONES_LIVRAISON.find((z) => z.id === id)?.quartiers ?? []),
];

/** D3 — chaque zone, dans l'ordre de référence, avec le tarif de la boutique ou `null`. */
export async function tarifs(
  db: PrismaClient,
  shopId: string,
  langue: Language,
): Promise<contrat.DeliveryRates> {
  const [zones, poses] = await Promise.all([
    db.deliveryZone.findMany({ orderBy: [{ position: 'asc' }, { id: 'asc' }] }),
    db.deliveryRate.findMany({ where: { shopId }, select: { zoneId: true, amount: true } }),
  ]);
  const montantDe = new Map(poses.map((r) => [r.zoneId, r.amount]));
  return {
    zones: zones.map((z) => ({
      zoneId: z.id,
      name: nom(z, langue),
      neighborhoods: quartiersAffiches(z.id),
      transitDays: z.transitDays,
      fallback: z.estRepli,
      amountAriary: montantDe.get(z.id) ?? null,
    })),
  };
}

/**
 * RZ-3, D3 — la grille en une transaction : un montant pose ou remplace le
 * tarif, `null` le retire. Une zone inconnue refuse tout (400) : rien n'est
 * écrit à moitié.
 */
export async function fixerTarifs(
  db: PrismaClient,
  shopId: string,
  grille: contrat.DeliveryRatesPut,
  langue: Language,
): Promise<contrat.DeliveryRates> {
  const ids = grille.rates.map((r) => r.zoneId);
  const connues = await db.deliveryZone.findMany({
    where: { id: { in: ids } },
    select: { id: true },
  });
  if (connues.length !== ids.length) {
    const ok = new Set(connues.map((z) => z.id));
    const fautives = Object.fromEntries(
      grille.rates.flatMap((r, k) =>
        ok.has(r.zoneId) ? [] : [[`tarifs.rates.${k}.zoneId`, 'zone inconnue']],
      ),
    );
    throw erreurs.requeteInvalide(fautives);
  }
  await db.$transaction(
    grille.rates.map((r) =>
      r.amountAriary === null
        ? db.deliveryRate.deleteMany({ where: { shopId, zoneId: r.zoneId } })
        : db.deliveryRate.upsert({
            where: { shopId_zoneId: { shopId, zoneId: r.zoneId } },
            create: { shopId, zoneId: r.zoneId, amount: r.amountAriary },
            update: { amount: r.amountAriary },
          }),
    ),
  );
  return tarifs(db, shopId, langue);
}

/**
 * RZ-2 — la zone d'un quartier : celle qui le liste (forme normalisée),
 * sinon le repli. Le repli existe toujours (seed) ; son absence est une
 * erreur d'installation, pas un cas métier.
 */
export async function zoneDe(db: PrismaClient, quartier: string): Promise<LigneZone> {
  const cle = JSON.stringify([contrat.normaliserQuartier(quartier)]);
  const [z] = await db.$queryRaw<LigneZone[]>`
    SELECT id, name, transit_days, is_fallback FROM delivery_zone
     WHERE neighborhoods @> ${cle}::jsonb OR is_fallback
     ORDER BY is_fallback, position
     LIMIT 1`;
  if (!z) throw new Error('Aucune zone de repli : lancer `pnpm db:seed`.');
  return z;
}

/**
 * RZ-4, RZ-5 — les frais d'une boutique pour une adresse du compte. Adresse
 * d'un autre ou supprimée, boutique inconnue ou supprimée : 404. La réponse
 * ne cite que la zone — ni le quartier, ni les repères.
 */
export async function frais(
  db: PrismaClient,
  userId: string,
  q: contrat.DeliveryFeeQuery,
  langue: Language,
): Promise<contrat.DeliveryFee> {
  const [adresse, boutique] = await Promise.all([
    db.address.findFirst({
      where: { id: q.addressId, userId, supprimeeLe: null },
      select: { quartier: true },
    }),
    db.shop.findFirst({ where: { id: q.shopId, deletedAt: null }, select: { id: true } }),
  ]);
  if (!adresse || !boutique) throw erreurs.introuvable();
  const z = await zoneDe(db, adresse.quartier);
  const zone = { id: z.id, name: nom(z, langue) };
  const tarif = await db.deliveryRate.findUnique({
    where: { shopId_zoneId: { shopId: boutique.id, zoneId: z.id } },
    select: { amount: true },
  });
  return tarif
    ? { deliverable: true, zone, amountAriary: tarif.amount, transitDays: z.transit_days }
    : { deliverable: false, zone };
}
