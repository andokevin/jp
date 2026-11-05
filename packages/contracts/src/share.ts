/**
 * Contrat — le partage : adresses publiques et aperçu de lien (S9.2, F1.19 RC-5)
 *
 * **Une seule vérité** (revue F1.19) : l'API, qui rend l'aperçu tant que le
 * site public n'a pas de serveur, et `apps/web`, qui le rendra ensuite,
 * lisent ces fonctions ; le mobile y prend les liens qu'il partage. Avant,
 * `apps/web` déclarait `/v/:slug` pendant que le mobile partageait `/b/`.
 *
 * **Tout texte est échappé** : un nom de boutique ou d'article est saisi par
 * une vendeuse ; sans échappement, `<script>` dans un nom serait exécuté par
 * le navigateur qui ouvre le lien.
 */
import { z } from 'zod';
import type { Language } from '@jp/i18n';

/** L'adresse publique ; les liens partagés y pointent. */
export const BASE_PUBLIQUE = 'https://jp.mg';

/** Les cinq pages partageables — les seules qu'`apps/web` portera. */
export const PAGES_PARTAGEABLES = [
  { chemin: '/b/:slug', quoi: 'vitrine vendeur', issue: 'F1.11' },
  { chemin: '/a/:id', quoi: 'fiche article', issue: 'F1.1' },
  { chemin: '/cadeau/:jeton', quoi: 'page cadeau', issue: 'F16.1' },
  { chemin: '/e/:slug', quoi: 'page événement', issue: 'F20.4' },
  { chemin: '/replay/:id', quoi: 'replay de direct', issue: 'F2.12' },
] as const;

export const lienVitrine = (slug: string) => `${BASE_PUBLIQUE}/b/${encodeURIComponent(slug)}`;
export const lienArticle = (id: string) => `${BASE_PUBLIQUE}/a/${encodeURIComponent(id)}`;
/** V2-8 (F7.11) — l'aperçu d'un direct. */
export const lienDirect = (id: string) => `${BASE_PUBLIQUE}/d/${encodeURIComponent(id)}`;

/**
 * La locale Open Graph de chaque langue. **Une table, pas un ternaire** : une
 * langue ajoutée à `@jp/i18n` casse le typage jusqu'à ce qu'on ait décidé de
 * sa locale.
 */
export const LOCALES_OG: Record<Language, string> = {
  en: 'en_US',
  fr: 'fr_MG',
  mg: 'mg_MG',
};

/** Échappe les cinq caractères qui ont un sens en HTML. */
export function echapper(texte: string): string {
  return texte
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** La description d'une carte d'aperçu : 200 caractères au plus, espaces réduits. */
export const DESCRIPTION_MAX = 200;
export function resume(texte: string | null, repli: string): string {
  const t = (texte ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return repli;
  return t.length <= DESCRIPTION_MAX ? t : `${t.slice(0, DESCRIPTION_MAX - 1).trimEnd()}…`;
}

/** Une image affichable dans l'aperçu : `https` bien formée seulement. */
export function imageSure(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    return new URL(u).protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
}

export interface Apercu {
  readonly titre: string;
  readonly description: string;
  readonly image: string | null;
  readonly url: string;
  readonly type: 'website' | 'product' | 'video.other';
  readonly langue: Language;
}

/** Les balises que Facebook, WhatsApp et Messenger lisent. */
export function balisesApercu(a: Apercu): string {
  const e = echapper;
  const image = imageSure(a.image);
  return [
    `<title>${e(a.titre)}</title>`,
    `<meta name="description" content="${e(a.description)}">`,
    `<meta property="og:site_name" content="JP">`,
    `<meta property="og:title" content="${e(a.titre)}">`,
    `<meta property="og:description" content="${e(a.description)}">`,
    ...(image ? [`<meta property="og:image" content="${e(image)}">`] : []),
    `<meta property="og:url" content="${e(a.url)}">`,
    `<meta property="og:type" content="${a.type}">`,
    `<meta property="og:locale" content="${LOCALES_OG[a.langue]}">`,
    // Twitter/X retombe sur og:* si `card` est présent.
    `<meta name="twitter:card" content="summary_large_image">`,
    `<link rel="canonical" href="${e(a.url)}">`,
  ].join('\n');
}

/**
 * La page entière (F1.19 D4) : les balises, et de quoi ouvrir l'application
 * pour la personne qui a cliqué.
 */
export function pageApercu(
  a: Apercu & { readonly lienApplication: string; readonly libelleOuvrir: string },
): string {
  const e = echapper;
  const image = imageSure(a.image);
  return [
    '<!doctype html>',
    `<html lang="${e(a.langue)}">`,
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    balisesApercu(a),
    '</head>',
    '<body style="font-family:system-ui,sans-serif;margin:0;padding:24px;max-width:480px">',
    ...(image ? [`<img src="${e(image)}" alt="" style="width:100%;border-radius:12px">`] : []),
    `<h1 style="font-size:22px">${e(a.titre)}</h1>`,
    `<p>${e(a.description)}</p>`,
    `<p><a href="${e(a.lienApplication)}" style="display:inline-block;padding:14px 20px;background:#111;color:#fff;border-radius:999px;text-decoration:none">${e(a.libelleOuvrir)}</a></p>`,
    '</body>',
    '</html>',
  ].join('\n');
}

// ── V2-8 — le partage vers WhatsApp et Facebook (F7.11) ───────────────────

/**
 * Ce qui se partage. Un lien COURT (`/p/:code`) est créé à chaque partage :
 * il rend l'aperçu (photo, nom, prix…) que WhatsApp et Facebook affichent,
 * ouvre l'application, et compte les ouvertures — le canal d'acquisition se
 * mesure, il ne se devine pas.
 */
export const SHARE_TARGETS = ['article', 'boutique', 'direct'] as const;
export type ShareTarget = (typeof SHARE_TARGETS)[number];

export const SHARE_CHANNELS = ['whatsapp', 'messenger', 'facebook', 'autre'] as const;
export type ShareChannel = (typeof SHARE_CHANNELS)[number];

/** Huit caractères sans ambiguïté (ni 0/O ni 1/l/I) : se lisent et se recopient. */
export const ALPHABET_CODE = 'abcdefghijkmnpqrstuvwxyz23456789';
export const CODE_LONGUEUR = 8;

/** `POST /partages` — la cible et le canal choisi. Sans compte possible. */
export const ShareCreateSchema = z
  .object({
    targetType: z.enum(SHARE_TARGETS),
    targetId: z.uuid(),
    channel: z.enum(SHARE_CHANNELS),
  })
  .strict();
export type ShareCreate = z.infer<typeof ShareCreateSchema>;

/** Le lien rendu, et l'aperçu tel que la destinataire le verra. */
export const ShareLinkSchema = z.object({
  code: z.string().length(CODE_LONGUEUR),
  url: z.url(),
  preview: z.object({
    title: z.string(),
    description: z.string(),
    image: z.string().nullable(),
  }),
});
export type ShareLink = z.infer<typeof ShareLinkSchema>;

/** Le texte du message partagé : le titre, puis le lien (l'aperçu suit le lien). */
export function messagePartage(l: ShareLink): string {
  return `${l.preview.title}\n${l.url}`;
}

export const PATHS = {
  partages: '/partages',
  court: (code: string = ':code') => `/p/${code === ':code' ? code : encodeURIComponent(code)}`,
  apercuDirect: '/d/:id',
} as const;
