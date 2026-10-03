/**
 * Le webhook Didit — F0.6, spec technique §5
 *
 * **Un signal, jamais une source de vérité** *(D2)*. La route ne fait que
 * quatre choses : fraîcheur, signature, enveloppe, empilement. Le corps
 * `decision` n'est pas lu — le travailleur relira `GET /decision/`. C'est ce qui
 * rend l'ordre d'arrivée et les rejeux sans effet.
 *
 * Tout ici est **pur** : ni base, ni réseau, ni horloge implicite. La route
 * (`routes.ts`) branche ces fonctions sur Fastify ; les tests les éprouvent sans
 * serveur.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

/** La fenêtre de Didit, qui recalcule `X-Timestamp` à chaque réessai (§5.3). */
export const FENETRE_S = 300;

export type Entetes = Readonly<Record<string, string | string[] | undefined>>;

function entete(entetes: Entetes, nom: string): string | undefined {
  const v = entetes[nom];
  return Array.isArray(v) ? v[0] : v;
}

/** Compare deux HMAC hexadécimaux en temps constant. */
function egaux(recuHex: string | undefined, attendu: Buffer): boolean {
  if (!recuHex || !/^[0-9a-fA-F]+$/.test(recuHex)) return false;
  const recu = Buffer.from(recuHex, 'hex');
  // `timingSafeEqual` LÈVE si les longueurs diffèrent : la comparaison de
  // longueur doit précéder. Elle ne fuit rien — la longueur d'un HMAC-SHA256
  // est publique.
  return recu.length === attendu.length && timingSafeEqual(recu, attendu);
}

/**
 * Le JSON canonique de `X-Signature-V2` : clés triées récursivement,
 * séparateurs compacts, Unicode non échappé. `JSON.stringify` n'échappe déjà
 * pas l'Unicode et n'ajoute aucun espace ; il reste à trier.
 *
 * **C'est le secours, pas la règle** *(D7)* : un nombre `1.0` écrit par Python
 * redevient `1` ici, et la signature tombe. Les octets bruts ne divergent pas.
 */
export function jsonCanonique(valeur: unknown): string {
  const trier = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(trier);
    if (v !== null && typeof v === 'object') {
      return Object.fromEntries(
        Object.keys(v as object)
          .sort()
          .map((k) => [k, trier((v as Record<string, unknown>)[k])]),
      );
    }
    return v;
  };
  return JSON.stringify(trier(valeur));
}

export type RaisonRejet = 'horodatage' | 'signature' | 'environnement';

/**
 * Vérifie fraîcheur et signature. Rend `null` si le message est authentique,
 * la raison du rejet sinon — **pour la métrique seulement** : la réponse HTTP
 * est un 401 identique dans les deux cas (§5.1), un message qui dirait lequel
 * aiderait à forger.
 *
 * `X-Signature-Simple` n'est jamais lue : elle ne couvre pas le corps.
 */
export function verifierSignature(
  brut: Buffer,
  entetes: Entetes,
  secret: string,
  maintenantS: number,
): RaisonRejet | null {
  const horodatage = Number(entete(entetes, 'x-timestamp'));
  if (!Number.isFinite(horodatage) || Math.abs(maintenantS - horodatage) > FENETRE_S) {
    return 'horodatage';
  }

  const hmac = (donnees: string | Buffer) => createHmac('sha256', secret).update(donnees).digest();

  // 1. Les octets bruts — ce qui ne peut pas diverger.
  if (egaux(entete(entetes, 'x-signature'), hmac(brut))) return null;

  // 2. Le secours V2, sur le JSON resérialisé. Un corps illisible ne signe rien.
  const v2 = entete(entetes, 'x-signature-v2');
  if (v2 !== undefined) {
    try {
      if (egaux(v2, hmac(jsonCanonique(JSON.parse(brut.toString('utf8')))))) return null;
    } catch {
      return 'signature';
    }
  }
  return 'signature';
}

/** L'enveloppe (§5.2). `decision` et `status` ne sont pas lus pour décider. */
export const EnveloppeSchema = z.object({
  event_id: z.string().min(1).optional(),
  webhook_type: z.string().min(1),
  session_id: z.string().min(1).optional(),
  environment: z.string().optional(),
  status: z.string().optional(),
});
export type Enveloppe = z.infer<typeof EnveloppeSchema>;

export type IssueWebhook =
  | { readonly code: 401; readonly raison: RaisonRejet }
  | { readonly code: 400 }
  | { readonly code: 200; readonly effet: 'ignore'; readonly pourquoi: string }
  | {
      readonly code: 200;
      readonly effet: 'empiler';
      readonly sessionId: string;
      readonly eventId: string | null;
    };

/**
 * La décision du webhook, entière et sans effet de bord — la route n'a plus
 * qu'à appliquer l'issue.
 *
 * L'ordre est celui de §5.1 : l'authenticité AVANT l'analyse. Un corps non
 * signé n'a pas à être lu, même pour dire qu'il est mal formé.
 */
export function recevoirWebhook(p: {
  readonly brut: Buffer;
  readonly entetes: Entetes;
  readonly secret: string;
  readonly environnement: 'live' | 'sandbox';
  readonly maintenantS: number;
}): IssueWebhook {
  const rejet = verifierSignature(p.brut, p.entetes, p.secret, p.maintenantS);
  if (rejet !== null) return { code: 401, raison: rejet };

  let json: unknown;
  try {
    json = JSON.parse(p.brut.toString('utf8'));
  } catch {
    return { code: 400 };
  }
  const parse = EnveloppeSchema.safeParse(json);
  if (!parse.success) return { code: 400 };
  const env = parse.data;

  // Un environnement mélangé vérifierait des boutiques avec des papiers de test.
  if (env.environment !== undefined && env.environment !== p.environnement) {
    return { code: 401, raison: 'environnement' };
  }
  // Les envois d'essai de la console : acquittés, sans effet, en production.
  if (entete(p.entetes, 'x-didit-test-webhook') === 'true' && p.environnement === 'live') {
    return { code: 200, effet: 'ignore', pourquoi: 'essai' };
  }
  // Toute autre famille est acquittée : une erreur ferait rejouer puis alerter
  // Didit pour un message dont on n'a que faire (§5.1).
  if (env.webhook_type !== 'status.updated') {
    return { code: 200, effet: 'ignore', pourquoi: env.webhook_type };
  }
  if (env.session_id === undefined) return { code: 400 };

  return { code: 200, effet: 'empiler', sessionId: env.session_id, eventId: env.event_id ?? null };
}
