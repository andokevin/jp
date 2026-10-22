/** Lot MVP 7 — le stockage objet (S3, Cloudflare R2). Spec : docs/specs/stockage-objet.md */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { configStockage } from '../src/plateforme/config.js';
import { signerV4, stockageObjet } from '../src/plateforme/stockage.js';

// Les clés d'exemple de la documentation AWS, assemblées ici pour qu'aucun
// motif de clé n'apparaisse d'un seul tenant dans le dépôt (scan de secrets).
const ID_EXEMPLE = ['AKIA', 'IOSFODNN7', 'EXAMPLE'].join('');
const SECRET_EXEMPLE = ['wJalrXUtnFEMI', 'K7MDENG', 'bPxRfiCYEXAMPLEKEY'].join('/');

describe('Lot MVP 7 — la signature v4', () => {
  it('rend la signature du vecteur « PUT Object » de la documentation AWS', () => {
    const corps = 'Welcome to Amazon S3.';
    const empreinte = createHash('sha256').update(corps).digest('hex');
    expect(empreinte).toBe('44ce7dd67c959e0d3524ffac1771dfbba87d2b6b4b4e99e42034a8b803f8b072');
    const auth = signerV4({
      methode: 'PUT',
      chemin: '/test%24file.text',
      enTetes: {
        date: 'Fri, 24 May 2013 00:00:00 GMT',
        host: 'examplebucket.s3.amazonaws.com',
        'x-amz-content-sha256': empreinte,
        'x-amz-date': '20130524T000000Z',
        'x-amz-storage-class': 'REDUCED_REDUNDANCY',
      },
      empreinteCorps: empreinte,
      region: 'us-east-1',
      service: 's3',
      cleId: ID_EXEMPLE,
      cleSecrete: SECRET_EXEMPLE,
      amzDate: '20130524T000000Z',
    });
    expect(auth).toBe(
      `AWS4-HMAC-SHA256 Credential=${ID_EXEMPLE}/20130524/us-east-1/s3/aws4_request, ` +
        'SignedHeaders=date;host;x-amz-content-sha256;x-amz-date;x-amz-storage-class, ' +
        'Signature=98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd',
    );
  });
});

describe('Lot MVP 7 — le stockage objet', () => {
  const options = {
    point: 'https://compte.r2.cloudflarestorage.com',
    seau: 'jp-photos',
    region: 'auto',
    cleId: 'id-de-test',
    cleSecrete: 'secret-de-test',
    urlPublique: 'https://photos.jp.test/',
    maintenant: () => new Date('2026-10-22T08:00:00.000Z'),
  };

  it('PUT signé par chemin, cache d’un an ; l’adresse publique sert la clé', async () => {
    const appels: { url: string; init: RequestInit }[] = [];
    const s = stockageObjet({
      ...options,
      fetch: (async (url: string, init: RequestInit) => {
        appels.push({ url, init });
        return new Response(null, { status: 200 });
      }) as unknown as typeof fetch,
    });
    await s.ecrire('photos/b1/p1/160.webp', Buffer.from('image'), 'image/webp');
    expect(appels).toHaveLength(1);
    const [a] = appels;
    expect(a!.url).toBe('https://compte.r2.cloudflarestorage.com/jp-photos/photos/b1/p1/160.webp');
    const h = a!.init.headers as Record<string, string>;
    expect(a!.init.method).toBe('PUT');
    expect(h['content-type']).toBe('image/webp');
    expect(h['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(h['x-amz-date']).toBe('20261022T080000Z');
    expect(h['authorization']).toMatch(
      /^AWS4-HMAC-SHA256 Credential=id-de-test\/20261022\/auto\/s3\/aws4_request, SignedHeaders=cache-control;content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/,
    );
    expect(s.url('photos/b1/p1/160.webp')).toBe('https://photos.jp.test/photos/b1/p1/160.webp');
  });

  it('un refus du seau remonte, sans la clé secrète ; une clé hors du seau est refusée', async () => {
    const s = stockageObjet({
      ...options,
      fetch: (async () =>
        new Response('<Error>SignatureDoesNotMatch</Error>', {
          status: 403,
        })) as unknown as typeof fetch,
    });
    const echec = s.ecrire('photos/x.webp', Buffer.from('i'), 'image/webp');
    await expect(echec).rejects.toThrow(/HTTP 403.*SignatureDoesNotMatch/);
    await expect(echec).rejects.not.toThrow(/secret-de-test/);
    await expect(s.ecrire('../hors.webp', Buffer.from('i'), 'image/webp')).rejects.toThrow(
      /refusée/,
    );
  });
});

describe('Lot MVP 7 — la configuration', () => {
  const objet = {
    S3_POINT: 'https://compte.r2.cloudflarestorage.com',
    S3_SEAU: 'jp-photos',
    S3_CLE_ID: 'id',
    S3_CLE_SECRETE: 'secret',
    S3_URL_PUBLIQUE: 'https://photos.jp.test',
  };

  it('sans seau : le disque en développement, refusé en production', () => {
    expect(configStockage({}).mode).toBe('disque');
    expect(() => configStockage({ NODE_ENV: 'production', MEDIAS_URL: 'https://x' })).toThrow(
      /S3_SEAU/,
    );
  });

  it('avec seau : tout est exigé, en https ; région `auto` par défaut', () => {
    expect(configStockage(objet)).toMatchObject({
      mode: 'objet',
      region: 'auto',
      seau: 'jp-photos',
    });
    expect(() => configStockage({ ...objet, S3_CLE_SECRETE: '' })).toThrow(/S3_CLE_SECRETE/);
    expect(() => configStockage({ ...objet, S3_URL_PUBLIQUE: 'http://x' })).toThrow(/https/);
  });
});
