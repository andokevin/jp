/**
 * V2-8 — le partage vers WhatsApp et Facebook (F7.11)
 *
 * Un partage crée (ou reprend) un lien COURT `/p/:code` dans `share_link`.
 * Ce lien rend lui-même la page d'aperçu — les balises Open Graph que
 * WhatsApp, Messenger et Facebook lisent pour afficher la photo, le nom et le
 * prix — avec le bouton « Ouvrir dans JP ». Chaque ouverture par une
 * personne est comptée (`clicks`) ; celles des robots d'aperçu ne le sont
 * pas : sinon chaque partage compterait une « ouverture » avant d'être lu.
 *
 * Une cible disparue (article retiré, boutique fermée) rend une page d'état
 * utile, jamais une erreur brute : le lien circule encore sur WhatsApp.
 */
import { randomInt } from 'node:crypto';
import { share as contrat } from '@jp/contracts';
import { translate, type Language } from '@jp/i18n';
import { ariary, formatBare } from '@jp/money';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { erreurs, ErreurMetier } from '../../plateforme/erreurs.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { estUuid } from '../../plateforme/uuid.js';
import { resumeBoutique, SELECT_RESUME_BOUTIQUE } from '../identite/index.js';
import { urlsPhoto } from './photos.js';
import * as vitrine from './vitrine.js';

/** Les robots d'aperçu et d'indexation : leurs lectures ne sont pas des ouvertures. */
const ROBOTS =
  /facebookexternalhit|facebot|whatsapp|telegrambot|twitterbot|slackbot|linkedinbot|discordbot|skypeuripreview|googlebot|bingbot|bot\b|crawler|spider/i;

export function estRobot(agent: string | undefined): boolean {
  return agent !== undefined && ROBOTS.test(agent);
}

/** Un code de huit caractères sans ambiguïté. */
export function nouveauCode(): string {
  let c = '';
  for (let i = 0; i < contrat.CODE_LONGUEUR; i += 1) {
    c += contrat.ALPHABET_CODE[randomInt(contrat.ALPHABET_CODE.length)];
  }
  return c;
}

/** Ce qu'il faut pour rendre la page d'aperçu d'une cible. */
export interface ApercuCible {
  readonly titre: string;
  readonly description: string;
  readonly image: string | null;
  /** L'adresse canonique de la cible (`/a/…`, `/b/…`, `/d/…`). */
  readonly url: string;
  readonly type: contrat.Apercu['type'];
  /** Le lien profond qui ouvre l'application. */
  readonly lienApplication: string;
}

const prix = (n: number) => formatBare(ariary(n));

/** L'aperçu d'une cible publique ; 404 (`introuvable`) si elle ne l'est plus. */
export async function apercuDe(
  db: PrismaClient,
  stockage: Stockage,
  type: contrat.ShareTarget,
  id: string,
  langue: Language,
): Promise<ApercuCible> {
  if (type === 'article') {
    const f = await vitrine.fiche(db, stockage, id);
    return {
      titre: `${f.name} — ${prix(f.priceAriary)} Ar`,
      description: contrat.resume(f.description, f.boutique.nom),
      image: f.photos[0]?.urls.list ?? null,
      url: contrat.lienArticle(f.id),
      type: 'product',
      lienApplication: `jp://article/${encodeURIComponent(f.id)}`,
    };
  }
  if (type === 'boutique') {
    const v = await vitrine.lire(db, stockage, id, 1);
    const b = v.header.boutique;
    return {
      titre: b.nom,
      description: contrat.resume(v.header.description, translate('preview.shop_fallback', langue)),
      image: b.logoUrl ?? v.articles.elements[0]?.cover?.list ?? null,
      url: contrat.lienVitrine(b.slug),
      type: 'website',
      lienApplication: `jp://b/${encodeURIComponent(b.slug)}`,
    };
  }
  if (!estUuid(id)) throw erreurs.introuvable();
  const d = await db.liveStream.findFirst({
    where: { id, shop: { deletedAt: null } },
    select: {
      id: true,
      title: true,
      status: true,
      shop: { select: SELECT_RESUME_BOUTIQUE },
      articles: {
        orderBy: { position: 'asc' },
        take: 1,
        select: {
          article: {
            select: {
              photos: { select: { storageKey: true }, orderBy: { position: 'asc' }, take: 1 },
            },
          },
        },
      },
    },
  });
  if (!d) throw erreurs.introuvable();
  const boutique = resumeBoutique(d.shop);
  const vif = d.status === 'ongoing' || d.status === 'paused';
  const photo = d.articles[0]?.article.photos[0];
  return {
    titre: vif
      ? `${translate('preview.live_now', langue, { shop: boutique.nom })} — ${d.title}`
      : `${boutique.nom} — ${d.title}`,
    description: translate(vif ? 'preview.live_now_desc' : 'preview.live_soon', langue),
    image: boutique.logoUrl ?? (photo ? urlsPhoto(stockage, photo.storageKey).list : null),
    url: contrat.lienDirect(d.id),
    type: 'video.other',
    lienApplication: `jp://direct/${encodeURIComponent(d.id)}`,
  };
}

/** La cible n'est plus publique (article retiré, boutique fermée, direct inconnu). */
function estIntrouvable(e: unknown): boolean {
  return e instanceof ErreurMetier && e.statut === 404;
}

export function partages(baseCourt: string) {
  const urlCourte = (code: string) => `${baseCourt}${contrat.PATHS.court(code)}`;

  return {
    /**
     * `POST /partages` — le lien court d'une cible, avec l'aperçu que verra la
     * destinataire. Un même partage (personne, cible, canal) reprend son
     * lien : les ouvertures s'additionnent au lieu de s'éparpiller.
     */
    async creer(
      db: PrismaClient,
      stockage: Stockage,
      createurId: string | null,
      saisie: contrat.ShareCreate,
      langue: Language,
    ): Promise<contrat.ShareLink> {
      const a = await apercuDe(db, stockage, saisie.targetType, saisie.targetId, langue);
      const existant = await db.shareLink.findFirst({
        where: {
          creatorId: createurId,
          targetType: saisie.targetType,
          targetId: saisie.targetId,
          channel: saisie.channel,
        },
        select: { code: true },
      });
      let code = existant?.code;
      for (let essai = 0; !code && essai < 3; essai += 1) {
        const tente = nouveauCode();
        try {
          await db.shareLink.create({
            data: {
              code: tente,
              creatorId: createurId,
              targetType: saisie.targetType,
              targetId: saisie.targetId,
              channel: saisie.channel,
            },
          });
          code = tente;
        } catch (e) {
          // Un code déjà pris (une chance sur des milliards) : un autre tirage.
          if ((e as { code?: string }).code !== 'P2002') throw e;
        }
      }
      if (!code) throw new Error('Aucun code de partage libre après trois tirages.');
      return {
        code,
        url: urlCourte(code),
        preview: { title: a.titre, description: a.description, image: a.image },
      };
    },

    /**
     * `GET /p/:code` — l'aperçu de la cible, et l'ouverture comptée si c'est
     * une personne. `null` : code inconnu ; `{ disparue }` : la cible n'est
     * plus publique.
     */
    async ouvrir(
      db: PrismaClient,
      stockage: Stockage,
      code: string,
      agent: string | undefined,
      langue: Language,
    ): Promise<{ readonly apercu: ApercuCible } | { readonly disparue: true } | null> {
      if (!/^[a-z0-9]{8}$/.test(code)) return null;
      const lien = await db.shareLink.findUnique({
        where: { code },
        select: { id: true, targetType: true, targetId: true },
      });
      if (!lien) return null;
      if (!estRobot(agent)) {
        await db.shareLink.update({ where: { id: lien.id }, data: { clicks: { increment: 1 } } });
      }
      try {
        const apercu = await apercuDe(
          db,
          stockage,
          lien.targetType as contrat.ShareTarget,
          lien.targetId,
          langue,
        );
        return { apercu };
      } catch (e) {
        if (estIntrouvable(e)) return { disparue: true };
        throw e;
      }
    },
  };
}
