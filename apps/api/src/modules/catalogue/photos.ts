/**
 * Les photos d'article — F1.1 (RA-5, D2, D3)
 *
 * Une photo arrive SEULE, avant son article : un corps binaire par requête.
 * Elle est réduite en trois tailles WebP carrées, écrites dans le stockage,
 * puis inscrite en base sans article. L'ORIGINAL n'est jamais gardé : une
 * liste ne doit pas pouvoir servir une photo de 4 Mo (C1, C2), et ce qui
 * n'est pas gardé ne peut pas fuir.
 */
import { randomUUID } from 'node:crypto';
import sharp, { type Sharp } from 'sharp';
import { article as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { ERREURS } from './erreurs.js';

const TAILLES = Object.entries(contrat.PHOTO_SIZES) as [contrat.PhotoSize, number][];

/** RA-5 — au-delà, une « photo » est une image de synthèse ou une attaque. */
const PIXELS_MAX = 50_000_000;

/** Les adresses des trois tailles d'une photo, depuis sa clé de stockage. */
export function urlsPhoto(stockage: Stockage, cle: string): contrat.PhotoUrls {
  return {
    thumb: stockage.url(`${cle}/${contrat.PHOTO_SIZES.thumb}.webp`),
    list: stockage.url(`${cle}/${contrat.PHOTO_SIZES.list}.webp`),
    detail: stockage.url(`${cle}/${contrat.PHOTO_SIZES.detail}.webp`),
  };
}

/**
 * RA-5 — trois WebP carrés. Le téléphone a déjà recadré ; le serveur recadre
 * quand même au centre (`cover`) : un client plus ancien, ou un autre client,
 * ne doit pas produire une vignette déformée. L'orientation EXIF est
 * appliquée, puis les métadonnées sont jetées (position GPS comprise).
 *
 * @throws PHOTO_INVALIDE si les octets ne sont pas une image lisible.
 */
export async function reduire(
  octets: Buffer,
): Promise<Readonly<Record<contrat.PhotoSize, Buffer>>> {
  let source: Sharp;
  try {
    source = sharp(octets, { limitInputPixels: PIXELS_MAX, failOn: 'error' }).rotate();
    const meta = await source.metadata();
    if (!meta.width || !meta.height) throw new Error('dimensions');
  } catch {
    throw ERREURS.PHOTO_INVALIDE();
  }
  const sorties = await Promise.all(
    TAILLES.map(async ([nom, cote]) => {
      try {
        const webp = await source
          .clone()
          .resize(cote, cote, { fit: 'cover', position: 'centre', withoutEnlargement: false })
          .webp({ quality: nom === 'thumb' ? 70 : 80 })
          .toBuffer();
        return [nom, webp] as const;
      } catch {
        throw ERREURS.PHOTO_INVALIDE();
      }
    }),
  );
  return Object.fromEntries(sorties) as Record<contrat.PhotoSize, Buffer>;
}

/**
 * D2 — reçoit une photo pour la boutique `shopId` : les fichiers d'abord, la
 * ligne ensuite. Dans cet ordre, un échec d'écriture ne laisse aucune ligne
 * qui pointe vers rien ; l'inverse laisserait une fiche avec une case vide.
 */
export async function televerser(
  db: PrismaClient,
  stockage: Stockage,
  shopId: string,
  octets: Buffer,
): Promise<contrat.PhotoUploaded> {
  const tailles = await reduire(octets);
  const id = randomUUID();
  const cle = `photos/${shopId}/${id}`;
  await Promise.all(
    TAILLES.map(([nom, cote]) =>
      stockage.ecrire(`${cle}/${cote}.webp`, tailles[nom], 'image/webp'),
    ),
  );
  await db.articlePhoto.create({ data: { id, shopId, storageKey: cle } });
  return { id, urls: urlsPhoto(stockage, cle) };
}
