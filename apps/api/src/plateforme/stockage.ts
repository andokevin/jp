/**
 * Le stockage des fichiers — F1.1 (D4)
 *
 * **Une interface, choisie au démarrage** : le disque en développement, la
 * mémoire dans les tests, un stockage objet compatible S3 (Cloudflare R2) en
 * production (lot MVP 7) — sans que les modules changent d'une ligne. La base ne
 * garde jamais une URL — seulement la CLÉ du fichier — parce que l'adresse
 * publique change avec le stockage, la clé non.
 */
import { createHash, createHmac } from 'node:crypto';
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

// ── Le stockage objet (S3, Cloudflare R2…) — lot MVP 7 ────────────────────────

const sha256 = (x: string | Buffer) => createHash('sha256').update(x).digest('hex');
const hmac = (cle: string | Buffer, x: string) => createHmac('sha256', cle).update(x).digest();

/** RFC 3986 : `encodeURIComponent` laisse passer `!'()*`, que S3 exige encodés. */
const encoderSegment = (x: string) =>
  encodeURIComponent(x).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/**
 * La signature AWS v4 d'une requête sans paramètres de requête — ce que fait
 * le SDK, en 30 lignes, sans dépendance. Rend l'en-tête `Authorization`.
 * Éprouvée contre le vecteur de la documentation AWS (`stockage.test.ts`).
 */
export function signerV4(r: {
  readonly methode: string;
  /** Déjà encodé, commençant par `/`. */
  readonly chemin: string;
  /** Noms en minuscules ; tous signés. `host` compris. */
  readonly enTetes: Readonly<Record<string, string>>;
  readonly empreinteCorps: string;
  readonly region: string;
  readonly service: string;
  readonly cleId: string;
  readonly cleSecrete: string;
  /** `AAAAMMJJTHHMMSSZ` */
  readonly amzDate: string;
}): string {
  const noms = Object.keys(r.enTetes).sort();
  const canoniques = noms.map((n) => `${n}:${r.enTetes[n]!.trim()}\n`).join('');
  const signes = noms.join(';');
  const requete = [r.methode, r.chemin, '', canoniques, signes, r.empreinteCorps].join('\n');
  const jour = r.amzDate.slice(0, 8);
  const portee = `${jour}/${r.region}/${r.service}/aws4_request`;
  const aSigner = ['AWS4-HMAC-SHA256', r.amzDate, portee, sha256(requete)].join('\n');
  const cle = hmac(
    hmac(hmac(hmac(`AWS4${r.cleSecrete}`, jour), r.region), r.service),
    'aws4_request',
  );
  const signature = createHmac('sha256', cle).update(aSigner).digest('hex');
  return `AWS4-HMAC-SHA256 Credential=${r.cleId}/${portee}, SignedHeaders=${signes}, Signature=${signature}`;
}

export interface OptionsStockageObjet {
  /** `https://<compte>.r2.cloudflarestorage.com`, `https://s3.eu-west-3.amazonaws.com`… */
  readonly point: string;
  readonly seau: string;
  /** `auto` pour R2. */
  readonly region: string;
  readonly cleId: string;
  readonly cleSecrete: string;
  /** L'adresse publique du seau (domaine R2 public, CDN) : ce que l'application affiche. */
  readonly urlPublique: string;
  readonly fetch?: typeof fetch;
  readonly maintenant?: () => Date;
}

/**
 * Le stockage de production : un seau compatible S3, en adressage par chemin
 * (`/{seau}/{clé}`, accepté par R2, MinIO et S3). Chaque fichier est écrit
 * avec un cache d'un an : une clé ne désigne jamais deux contenus.
 */
export function stockageObjet(o: OptionsStockageObjet): Stockage {
  const point = new URL(o.point.replace(/\/+$/, ''));
  const publique = o.urlPublique.replace(/\/+$/, '');
  const f = o.fetch ?? globalThis.fetch.bind(globalThis);
  return {
    async ecrire(cle, octets, type) {
      if (!cle || cle.includes('..') || cle.startsWith('/')) {
        throw new Error(`clé de stockage refusée : ${cle}`);
      }
      const chemin = `/${encoderSegment(o.seau)}/${cle.split('/').map(encoderSegment).join('/')}`;
      const amzDate = (o.maintenant?.() ?? new Date())
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d{3}/, '');
      const empreinte = sha256(octets);
      const enTetes = {
        'cache-control': 'public, max-age=31536000, immutable',
        'content-type': type,
        host: point.host,
        'x-amz-content-sha256': empreinte,
        'x-amz-date': amzDate,
      };
      const authorization = signerV4({
        methode: 'PUT',
        chemin,
        enTetes,
        empreinteCorps: empreinte,
        region: o.region,
        service: 's3',
        cleId: o.cleId,
        cleSecrete: o.cleSecrete,
        amzDate,
      });
      const { host: _hote, ...autres } = enTetes;
      const r = await f(`${point.origin}${chemin}`, {
        method: 'PUT',
        headers: { ...autres, authorization },
        body: new Uint8Array(octets),
      });
      if (!r.ok) {
        // Le corps d'erreur S3 dit pourquoi (signature, droits) ; jamais la clé secrète.
        const detail = (await r.text().catch(() => '')).slice(0, 300);
        throw new Error(`stockage objet : écriture refusée (HTTP ${r.status}) ${detail}`);
      }
    },
    url: (cle) => `${publique}/${cle}`,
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
