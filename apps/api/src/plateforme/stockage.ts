/**
 * Le stockage des fichiers — F1.1 (D4)
 *
 * **Une interface, choisie au démarrage** : le disque en développement, la
 * mémoire dans les tests ; un stockage objet (S3) la remplira à la mise en
 * production, sans que le module catalogue change d'une ligne. La base ne
 * garde jamais une URL — seulement la CLÉ du fichier — parce que l'adresse
 * publique change avec le stockage, la clé non.
 */
import { createReadStream } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, normalize, sep } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { PUBLIQUE } from './acces.js';
import { erreurs } from './erreurs.js';

export interface Stockage {
  /** Écrit `octets` sous `cle` (chemin relatif, `/` comme séparateur). */
  ecrire(cle: string, octets: Buffer, type: string): Promise<void>;
  /** L'adresse publique du fichier `cle`. */
  url(cle: string): string;
}

/** Le stockage des tests : rien ne touche le disque, tout se relit. */
export function stockageMemoire(base = 'memoire://medias'): Stockage & {
  readonly fichiers: ReadonlyMap<string, { readonly octets: Buffer; readonly type: string }>;
} {
  const fichiers = new Map<string, { octets: Buffer; type: string }>();
  return {
    fichiers,
    async ecrire(cle, octets, type) {
      fichiers.set(cle, { octets, type });
    },
    url: (cle) => `${base}/${cle}`,
  };
}

/** Une clé ne sort jamais de son dossier : pas de `..`, pas de chemin absolu. */
function cheminSur(dossier: string, cle: string): string | null {
  if (cle.length === 0 || cle.includes('\0')) return null;
  const chemin = normalize(join(dossier, cle));
  return chemin.startsWith(normalize(dossier) + sep) ? chemin : null;
}

/**
 * Le stockage du développement : un dossier (`MEDIAS_DOSSIER`), servi sous
 * `urlBase` (`MEDIAS_URL`, joignable depuis le téléphone).
 */
export function stockageDisque(options: {
  readonly dossier: string;
  readonly urlBase: string;
}): Stockage {
  const base = options.urlBase.replace(/\/+$/, '');
  return {
    async ecrire(cle, octets) {
      const chemin = cheminSur(options.dossier, cle);
      if (!chemin) throw new Error(`clé de stockage refusée : ${cle}`);
      await mkdir(dirname(chemin), { recursive: true });
      await writeFile(chemin, octets);
    },
    url: (cle) => `${base}/${cle}`,
  };
}

const TYPES: Readonly<Record<string, string>> = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

/**
 * Sert le dossier du stockage disque sous `GET /medias/*`. Monté par
 * `main.ts`, HORS des modules : en production, un stockage objet sert ses
 * fichiers lui-même et cette route n'existe pas.
 *
 * Publique (une photo d'article se voit sans compte), et **mise en cache un
 * an** : une clé ne désigne jamais deux contenus différents — une photo
 * remplacée a une clé neuve.
 */
export function enregistrerMedias(app: FastifyInstance, dossier: string): void {
  app.get('/medias/*', PUBLIQUE, async (req, reply) => {
    const cle = (req.params as { '*': string })['*'];
    const chemin = cheminSur(dossier, cle);
    const extension = cle.split('.').pop()?.toLowerCase() ?? '';
    const type = TYPES[extension];
    if (!chemin || !type) throw erreurs.introuvable();
    const infos = await stat(chemin).catch(() => null);
    if (!infos?.isFile()) throw erreurs.introuvable();
    return reply
      .header('content-type', type)
      .header('cache-control', 'public, max-age=31536000, immutable')
      .send(createReadStream(chemin));
  });
}
