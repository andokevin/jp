/**
 * V2-4a — le direct sans la vidéo : la machine à états, un seul direct
 * vivant par boutique, l'article à l'écran, « Je prends » en direct, le chat
 * et sa modération, le bilan. Contre un vrai PostgreSQL ; le prestataire
 * vidéo est factice (aucun appel réseau).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { article as contratArticle, follow, live as contrat } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { enregistrerRoutesFidelite } from '../src/modules/fidelite/routes.js';
import { enregistrerRoutesDirect } from '../src/modules/direct/routes.js';
import { reservations } from '../src/modules/stock/index.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;
const stockage = stockageMemoire();
let jpeg: Buffer;
const ROBES = '01920000-0000-7000-8000-000000000102';
const cle = () => ({ 'idempotency-key': crypto.randomUUID() });

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => {
      const limiteur = new Limiteur();
      enregistrerRoutesCatalogue(f, db, limiteur, stockage);
      enregistrerRoutesFidelite(f, db, limiteur);
      enregistrerRoutesDirect(f, db, limiteur, stockage);
    },
  });
  await app.ready();
  jpeg = await sharp({
    create: { width: 300, height: 300, channels: 3, background: { r: 200, g: 120, b: 20 } },
  })
    .jpeg()
    .toBuffer();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

async function compte(prenom = 'Hanta') {
  const u = await base.prisma.user.create({
    data: { email: unEmailNeuf('direct'), firstName: prenom, language: 'fr' },
  });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { u, entetes: enTeteBearer(s.jetonAcces) };
}

async function vendeuse() {
  const c = await compte('Tiana');
  const r = await app.inject({
    method: 'POST',
    url: contratArticle.PATHS.boutique,
    headers: { ...c.entetes, ...cle() },
    payload: { name: `Boutique ${crypto.randomUUID().slice(0, 6)}` },
  });
  const boutique = contratArticle.ShopOwnSchema.parse(r.json());
  // Elle encaisse (F1.15) : sans cela, aucune réservation n'est acceptée.
  await base.prisma.shop.update({
    where: { id: boutique.id },
    data: { verificationStatus: 'verified', mobileMoneyMsisdn: '+261340000099' },
  });
  return { ...c, boutique };
}

async function articleEnLigne(v: Awaited<ReturnType<typeof vendeuse>>, nom = 'Robe wax') {
  const p = await app.inject({
    method: 'POST',
    url: contratArticle.PATHS.photos,
    headers: { ...v.entetes, ...cle(), 'content-type': 'image/jpeg' },
    payload: jpeg,
  });
  const a = await app.inject({
    method: 'POST',
    url: contratArticle.PATHS.articles,
    headers: { ...v.entetes, ...cle() },
    payload: {
      universeKey: 'mode',
      name: nom,
      priceAriary: 40_000,
      photoIds: [p.json().id],
      categoryId: ROBES,
      variants: [
        { size: 'S', quantity: 1 },
        { size: 'M', quantity: 2 },
      ],
    },
  });
  const fiche = contratArticle.ArticleOwnSchema.parse(a.json());
  await app.inject({
    method: 'PATCH',
    url: contratArticle.PATHS.statut(fiche.id),
    headers: v.entetes,
    payload: { status: 'online' },
  });
  return fiche;
}

async function unDirect(v: Awaited<ReturnType<typeof vendeuse>>, articleIds: string[] = []) {
  const r = await app.inject({
    method: 'POST',
    url: contrat.PATHS.directs,
    headers: { ...v.entetes, ...cle() },
    payload: { title: 'Arrivage robes wax', articleIds },
  });
  expect(r.statusCode).toBe(201);
  return contrat.LiveOwnSchema.parse(r.json());
}

const action = (v: { entetes: Record<string, string> }, url: string, payload?: unknown) =>
  app.inject({
    method: payload === undefined ? 'POST' : 'PUT',
    url,
    headers: v.entetes,
    ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }),
  });

describe('V2-4a — la machine à états (F2.1, F2.3)', () => {
  it('planifier, démarrer (abonnées prévenues), pause, reprise, arrêter ; rejouer ne change rien', async () => {
    const v = await vendeuse();
    const a = await articleEnLigne(v);
    const abonnee = await compte('Rado');
    await app.inject({
      method: 'PUT',
      url: follow.PATHS.abonnement(v.boutique.id),
      headers: abonnee.entetes,
    });

    const d = await unDirect(v, [a.id]);
    expect(d).toMatchObject({ status: 'scheduled', startedAt: null, report: null });
    expect(d.articles.map((x) => [x.id, x.available])).toEqual([[a.id, 3]]);
    expect(d.video).toEqual({ provider: 'factice', ingestUrl: null, playbackUrl: null });

    const r1 = await action(v, contrat.PATHS.demarrer(d.id));
    expect(r1.statusCode).toBe(200);
    expect(r1.json()).toMatchObject({ status: 'ongoing' });
    expect(r1.json().startedAt).not.toBeNull();
    const notifs = await base.prisma.notification.findMany({
      where: { recipientId: abonnee.u.id, type: 'abonnement.direct' },
    });
    expect(notifs).toHaveLength(1);
    expect(notifs[0]?.data).toMatchObject({ liveStreamId: d.id });

    expect((await action(v, contrat.PATHS.demarrer(d.id))).json().status).toBe('ongoing');
    expect((await action(v, contrat.PATHS.pause(d.id))).json().status).toBe('paused');
    const reprise = await action(v, contrat.PATHS.demarrer(d.id));
    expect(reprise.json()).toMatchObject({ status: 'ongoing', startedAt: r1.json().startedAt });

    const fin = await action(v, contrat.PATHS.arreter(d.id));
    expect(fin.json()).toMatchObject({ status: 'ended', onscreenArticleId: null });
    expect(fin.json().report).not.toBeNull();
    expect((await action(v, contrat.PATHS.arreter(d.id))).statusCode).toBe(200);
    // Un direct terminé ne redémarre pas.
    expect((await action(v, contrat.PATHS.demarrer(d.id))).json().code).toBe('DIRECT_ETAT');
  });

  it('un seul direct vivant par boutique, même sous deux démarrages simultanés', async () => {
    const v = await vendeuse();
    const [d1, d2] = [await unDirect(v), await unDirect(v)];
    const [r1, r2] = await Promise.all([
      action(v, contrat.PATHS.demarrer(d1.id)),
      action(v, contrat.PATHS.demarrer(d2.id)),
    ]);
    expect([r1.statusCode, r2.statusCode].sort()).toEqual([200, 409]);
    const refus = r1.statusCode === 409 ? r1 : r2;
    expect(refus.json().code).toBe('DIRECT_DEJA_EN_COURS');
  });

  it('refuse un article d’une autre boutique ou hors ligne, une date passée, un direct d’une autre', async () => {
    const [v, autre] = [await vendeuse(), await vendeuse()];
    const sien = await articleEnLigne(autre);
    const r = await app.inject({
      method: 'POST',
      url: contrat.PATHS.directs,
      headers: { ...v.entetes, ...cle() },
      payload: { title: 'X', articleIds: [sien.id] },
    });
    expect(r.statusCode).toBe(400);
    expect(r.json().champs).toMatchObject({ articleIds: 'indisponible' });
    const passe = await app.inject({
      method: 'POST',
      url: contrat.PATHS.directs,
      headers: { ...v.entetes, ...cle() },
      payload: { title: 'X', scheduledStartAt: new Date(Date.now() - 3_600_000).toISOString() },
    });
    expect(passe.json().champs).toMatchObject({ scheduledStartAt: 'passe' });
    const d = await unDirect(autre);
    expect((await action(v, contrat.PATHS.demarrer(d.id))).statusCode).toBe(404);
  });
});

describe('V2-4a — l’article à l’écran et « Je prends » (F2.4, F2.6)', () => {
  it('l’acheteuse voit l’article et ses tailles ; réserve pendant le direct, plus après', async () => {
    const v = await vendeuse();
    const [a, b] = [await articleEnLigne(v, 'Robe'), await articleEnLigne(v, 'Lamba')];
    const d = await unDirect(v, [a.id]);
    // Hors direct, rien ne se met à l'écran.
    expect((await action(v, contrat.PATHS.aLecran(d.id), { articleId: a.id })).statusCode).toBe(
      409,
    );
    await action(v, contrat.PATHS.demarrer(d.id));
    const ecran = await action(v, contrat.PATHS.aLecran(d.id), { articleId: a.id });
    const premiere = contrat.LiveOwnSchema.parse(ecran.json()).articles[0]?.onscreenAt;
    expect(premiere).not.toBeNull();
    // Un article hors liste entre dans la liste en passant à l'écran.
    const ecranB = contrat.LiveOwnSchema.parse(
      (await action(v, contrat.PATHS.aLecran(d.id), { articleId: b.id })).json(),
    );
    expect(ecranB.articles.map((x) => x.id)).toEqual([a.id, b.id]);
    await action(v, contrat.PATHS.aLecran(d.id), { articleId: a.id });

    const pub = contrat.LivePublicSchema.parse(
      (await app.inject({ method: 'GET', url: contrat.PATHS.public(d.id) })).json(),
    );
    expect(pub.status).toBe('ongoing');
    expect(pub.onscreen?.id).toBe(a.id);
    expect(pub.onscreen?.variants.map((x) => [x.size, x.available])).toEqual([
      ['S', 1],
      ['M', 2],
    ]);
    // La première minute à l'écran est gardée (F2.16).
    const relu = contrat.LiveOwnSchema.parse(
      (
        await app.inject({ method: 'GET', url: contrat.PATHS.direct(d.id), headers: v.entetes })
      ).json(),
    );
    expect(relu.articles[0]?.onscreenAt).toBe(premiere);

    const acheteuse = await compte('Mialy');
    const variantS = pub.onscreen!.variants[0]!.id;
    const r = await reservations.reserver(
      base.prisma,
      { userId: acheteuse.u.id },
      { variantId: variantS, quantity: 1, origin: 'direct', liveStreamId: d.id },
    );
    expect(r.reservation.status).toBe('active');
    const panneau = contrat.LiveOwnSchema.parse(
      (
        await app.inject({ method: 'GET', url: contrat.PATHS.direct(d.id), headers: v.entetes })
      ).json(),
    );
    expect(panneau.reservations.active).toBe(1);
    expect(panneau.articles[0]).toMatchObject({ id: a.id, available: 2 });

    // Le bilan : B a été montrée, jamais prise.
    const fin = contrat.LiveOwnSchema.parse((await action(v, contrat.PATHS.arreter(d.id))).json());
    expect(fin.report?.unsold.map((x) => x.name)).toEqual(['Lamba']);
    const apres = await compte('Soa');
    await expect(
      reservations.reserver(
        base.prisma,
        { userId: apres.u.id },
        {
          variantId: pub.onscreen!.variants[1]!.id,
          quantity: 1,
          origin: 'direct',
          liveStreamId: d.id,
        },
      ),
    ).rejects.toMatchObject({ code: 'RESERVATION_IMPOSSIBLE' });
  });
});

describe('V2-4a — le chat (F2.10, F2.11)', () => {
  it('écrire avec un compte ; lire sans ; un numéro refusé ; masquer ; fermé après la fin', async () => {
    const v = await vendeuse();
    const d = await unDirect(v);
    const a = await compte('Hanta');
    const ecrire = (entetes: Record<string, string>, text: string) =>
      app.inject({
        method: 'POST',
        url: contrat.PATHS.messages(d.id),
        headers: entetes,
        payload: { text },
      });

    expect((await ecrire(a.entetes, 'Bonjour')).json().code).toBe('DIRECT_FERME');
    await action(v, contrat.PATHS.demarrer(d.id));
    expect(
      (
        await app.inject({
          method: 'POST',
          url: contrat.PATHS.messages(d.id),
          payload: { text: 'x' },
        })
      ).statusCode,
    ).toBe(401);
    const tel = await ecrire(a.entetes, 'Appelez-moi au 034 12 345 67');
    expect(tel.statusCode).toBe(400);
    expect(tel.json().champs).toMatchObject({ text: 'coordonnees' });

    const m1 = contrat.LiveMessageSchema.parse(
      (await ecrire(a.entetes, 'Taille M dispo ?')).json(),
    );
    const m2 = contrat.LiveMessageSchema.parse((await ecrire(v.entetes, 'Oui, deux !')).json());
    expect(m2.fromShop).toBe(true);

    const tous = contrat.LiveMessagesSchema.parse(
      (await app.inject({ method: 'GET', url: contrat.PATHS.messages(d.id) })).json(),
    );
    expect(tous.elements.map((m) => m.text)).toEqual(['Taille M dispo ?', 'Oui, deux !']);
    const suite = contrat.LiveMessagesSchema.parse(
      (
        await app.inject({ method: 'GET', url: `${contrat.PATHS.messages(d.id)}?apres=${m1.id}` })
      ).json(),
    );
    expect(suite.elements.map((m) => m.id)).toEqual([m2.id]);

    const masque = await app.inject({
      method: 'PATCH',
      url: contrat.PATHS.moderer(d.id, m1.id),
      headers: v.entetes,
      payload: { hidden: true },
    });
    expect(masque.statusCode).toBe(204);
    const public_ = (await app.inject({ method: 'GET', url: contrat.PATHS.messages(d.id) })).json();
    expect(public_.elements.map((m: { id: string }) => m.id)).toEqual([m2.id]);
    const boutique = (
      await app.inject({ method: 'GET', url: contrat.PATHS.messages(d.id), headers: v.entetes })
    ).json();
    expect(boutique.elements[0]).toMatchObject({ id: m1.id, hidden: true });
    // Une autre boutique ne modère pas ce direct.
    const autre = await vendeuse();
    const refus = await app.inject({
      method: 'PATCH',
      url: contrat.PATHS.moderer(d.id, m2.id),
      headers: autre.entetes,
      payload: { hidden: true },
    });
    expect(refus.statusCode).toBe(404);
  });

  it('les routes ouvertes du direct sont exactement celles-ci', async () => {
    const enCours = await app.inject({ method: 'GET', url: contrat.PATHS.enCours });
    expect(contrat.LiveNowListSchema.safeParse(enCours.json()).success).toBe(true);
    expect(app.routesOuvertes().filter((r) => r.includes('/directs'))).toEqual([
      'GET /boutiques/:ref/directs (public)',
      'GET /directs (public)',
      'GET /directs/:id (public)',
      'GET /directs/:id/messages (public)',
    ]);
  });
});
