/**
 * Le client C4M — lot P (second moyen d'encaissement, à côté de Papi)
 *
 * Doc : « API Paiement C4M — guide d'intégration v1.0 » (02/11/2026).
 * `POST /payments` (MVola : la demande arrive sur le téléphone du payeur, il
 * confirme avec son code secret) et `GET /payments/{id}` — **la relecture
 * fait foi**, comme chez Papi : un webhook n'est qu'un signal.
 *
 * Trois choses que ce fichier garantit :
 *   - la clé d'idempotence est **notre référence de tentative** (« JP-1042-2 ») :
 *     un envoi rejoué rend le même paiement, jamais un second débit ;
 *   - une réponse 2xx incomprise est une panne, jamais un succès ;
 *   - la signature d'un webhook est vérifiée sur le **corps brut**, à temps
 *     constant, avec un horodatage de 5 minutes au plus (`verifierSignature`).
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { PrestataireIndisponible, type EtatLien } from './prestataire.js';

const DELAI_MS = 15_000;
/** Doc §8 — au-delà, un webhook est un rejeu. */
export const TOLERANCE_SIGNATURE_S = 300;

export const STATUTS_C4M = ['pending', 'paid', 'failed', 'cancelled', 'expired'] as const;
export type StatutC4M = (typeof STATUTS_C4M)[number];

const paiementSchema = z.object({
  id: z.string().regex(/^XP-[0-9A-F]{20}$/i),
  status: z.enum(STATUTS_C4M),
  method: z.string(),
  amount_mga: z.number().int(),
  failure_reason: z.string().nullable().optional(),
  expires_at: z.string().nullable().optional(),
  next_action: z.object({ type: z.string(), url: z.string().optional() }).nullable().optional(),
});
export type PaiementC4M = z.infer<typeof paiementSchema>;

const reponse = z.object({ success: z.literal(true), data: paiementSchema });
const erreur = z.object({
  success: z.literal(false),
  error: z.object({ code: z.string(), message: z.string().optional() }),
});

/** Doc §9 — 422 : le numéro, le montant… La demande n'est jamais partie : le dire à la personne. */
export class DemandeRefuseeC4M extends Error {
  override readonly name = 'DemandeRefuseeC4M';
  constructor(readonly code: string) {
    super(`C4M a refusé la demande (${code})`);
  }
}

export interface DemandeC4M {
  /** Notre référence de tentative : la clé d'idempotence (8 à 64 caractères). */
  readonly reference: string;
  readonly montant: number;
  /** « 03xxxxxxxx » — normalisé par `payment.numeroMvola`. */
  readonly telephone: string;
  readonly nom: string;
  readonly description: string;
  /** Le numéro de commande, renvoyé tel quel et filtrable chez C4M. */
  readonly referenceExterne: string;
  readonly paymentId: string;
}

export interface ClientC4M {
  creer(d: DemandeC4M): Promise<PaiementC4M>;
  /** `null` : inconnu de C4M (404). */
  relire(id: string): Promise<PaiementC4M | null>;
}

export function clientC4M(o: {
  readonly cle: string;
  readonly urlBase: string;
  /** Injecté par les tests ; `fetch` global sinon. */
  readonly fetch?: typeof fetch;
}): ClientC4M {
  const appeler = o.fetch ?? fetch;

  async function envoyer(chemin: string, init: RequestInit): Promise<Response> {
    try {
      return await appeler(`${o.urlBase}${chemin}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${o.cle}`,
          Accept: 'application/json',
          ...init.headers,
        },
        signal: AbortSignal.timeout(DELAI_MS),
      });
    } catch {
      throw new PrestataireIndisponible(null);
    }
  }

  async function lire(r: Response): Promise<PaiementC4M> {
    const corps = reponse.safeParse(await r.json().catch(() => null));
    if (!corps.success) throw new PrestataireIndisponible(r.status);
    return corps.data.data;
  }

  return {
    async creer(d) {
      const r = await envoyer('/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': d.reference },
        body: JSON.stringify({
          amount_mga: d.montant,
          method: 'mvola',
          description: d.description.slice(0, 255),
          external_reference: d.referenceExterne.slice(0, 120),
          customer: { phone: d.telephone, name: d.nom.slice(0, 120) },
          metadata: { paymentId: d.paymentId },
        }),
      });
      if (r.status === 422) {
        const e = erreur.safeParse(await r.json().catch(() => null));
        throw new DemandeRefuseeC4M(e.success ? e.data.error.code : 'VALIDATION_ERROR');
      }
      if (!r.ok) throw new PrestataireIndisponible(r.status);
      return lire(r);
    },

    async relire(id) {
      const r = await envoyer(`/payments/${encodeURIComponent(id)}`, { method: 'GET' });
      if (r.status === 404) return null;
      if (!r.ok) throw new PrestataireIndisponible(r.status);
      return lire(r);
    },
  };
}

/**
 * Ce que dit C4M, dans les mots du module (`EtatLien`, ceux de Papi) : un seul
 * `appliquer` pour les deux prestataires.
 */
export function etatDepuisC4M(p: PaiementC4M): EtatLien {
  const lien =
    p.status === 'paid'
      ? 'PAID'
      : p.status === 'pending'
        ? 'ACTIVE'
        : p.status === 'expired'
          ? 'EXPIRED'
          : 'DISABLED';
  return {
    lien,
    tentative:
      p.status === 'paid'
        ? 'SUCCESS'
        : p.status === 'pending'
          ? 'PENDING'
          : p.status === 'failed'
            ? 'FAILED'
            : null,
    methode: p.method === 'mvola' ? 'MVOLA' : p.method === 'stripe' ? 'BRED' : null,
    montant: p.amount_mga,
    referencePrestataire: p.id,
    jetonNotification: '',
    message: p.failure_reason ?? null,
  };
}

/**
 * Doc §8 — `C4M-Signature: t=<unix>,v1=<hex>`, `v1 = HMAC-SHA256(secret, "t.corps")`.
 * Sur le corps **brut**, à temps constant, horodatage à 5 minutes au plus.
 */
export function verifierSignature(
  corpsBrut: string,
  entete: string | undefined,
  secret: string,
  maintenantS: number,
): boolean {
  if (!entete) return false;
  const parts = new Map(
    entete.split(',').map((kv) => {
      const i = kv.indexOf('=');
      return [kv.slice(0, i).trim(), kv.slice(i + 1).trim()] as const;
    }),
  );
  const t = Number(parts.get('t'));
  const v1 = parts.get('v1') ?? '';
  if (!Number.isInteger(t) || Math.abs(maintenantS - t) > TOLERANCE_SIGNATURE_S) return false;
  if (!/^[0-9a-f]{64}$/i.test(v1)) return false;
  const attendue = createHmac('sha256', secret).update(`${t}.${corpsBrut}`).digest('hex');
  return timingSafeEqual(Buffer.from(v1.toLowerCase(), 'hex'), Buffer.from(attendue, 'hex'));
}

/** Le corps d'un webhook : l'identifiant du paiement suffit — la relecture décide. */
export const WebhookC4MSchema = z.object({
  id: z.string(),
  type: z.string(),
  data: z.object({ id: z.string() }),
});
