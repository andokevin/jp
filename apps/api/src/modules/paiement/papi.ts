/**
 * Le client Papi — F4.1 (D1). Documentation : « Créer un lien de paiement »
 * et « Relire un lien de paiement » (docs.papi.mg).
 *
 *   POST {base}/engine/api/payment-links            en-tête `Token`
 *   GET  {base}/engine/api/payment-links/{reference}
 *
 * **Ce fichier ne journalise rien** : un lien de paiement est un droit au
 * porteur, le jeton de notification un secret, le téléphone du payeur une
 * donnée personnelle. Les erreurs levées ne portent que le statut HTTP.
 *
 * `.passthrough()` n'est utilisé nulle part : un champ que ces schémas ne
 * nomment pas n'entre pas dans le processus.
 */
import { z } from 'zod';
import {
  LienEnConflit,
  PrestataireIndisponible,
  STATUTS_LIEN,
  STATUTS_TENTATIVE,
  type DemandeLien,
  type EtatLien,
  type Lien,
  type PrestatairePaiement,
} from './prestataire.js';

const DELAI_MS = 15_000;

const reponseCreation = z.object({
  data: z.object({
    paymentLink: z.url(),
    notificationToken: z.string().min(1),
    linkExpirationDateTime: z.number().int().positive(),
  }),
});

const reponseRelecture = z.object({
  data: z.object({
    linkStatus: z.enum(STATUTS_LIEN),
    paymentStatus: z.enum(STATUTS_TENTATIVE).nullable(),
    paymentMethod: z.string().nullable(),
    amount: z.number(),
    papiPaymentReference: z.string().nullable(),
    notificationToken: z.string(),
    message: z.string().nullable(),
  }),
});

export function clientPapi(o: {
  readonly cle: string;
  readonly urlBase: string;
  /** Injecté par les tests ; `fetch` global sinon. */
  readonly fetch?: typeof fetch;
}): PrestatairePaiement {
  const appeler = o.fetch ?? fetch;
  const url = (chemin: string) => `${o.urlBase}/engine/api/payment-links${chemin}`;

  async function envoyer(chemin: string, init: RequestInit): Promise<Response> {
    try {
      return await appeler(url(chemin), {
        ...init,
        headers: { Token: o.cle, Accept: 'application/json', ...init.headers },
        signal: AbortSignal.timeout(DELAI_MS),
      });
    } catch {
      // Réseau, délai dépassé : rien n'est su — l'appelant réessaiera.
      throw new PrestataireIndisponible(null);
    }
  }

  async function lireJson<S extends z.ZodType>(r: Response, schema: S): Promise<z.output<S>> {
    const corps = schema.safeParse(await r.json().catch(() => null));
    // Une réponse 2xx que l'on ne comprend pas : la traiter comme une panne,
    // jamais comme un succès.
    if (!corps.success) throw new PrestataireIndisponible(r.status);
    return corps.data;
  }

  return {
    async creerLien(d: DemandeLien): Promise<Lien> {
      const r = await envoyer('', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: d.montant,
          clientName: d.client,
          reference: d.reference,
          description: d.description.slice(0, 255),
          successUrl: d.urlSucces,
          failureUrl: d.urlEchec,
          notificationUrl: d.urlNotification,
          validDuration: d.dureeHeures,
          isTestMode: d.modeTest,
          ...(d.modeTest ? { testReason: 'JP — recette' } : {}),
        }),
      });
      if (r.status === 409) throw new LienEnConflit(d.reference);
      if (!r.ok) throw new PrestataireIndisponible(r.status);
      const { data } = await lireJson(r, reponseCreation);
      return {
        url: data.paymentLink,
        jetonNotification: data.notificationToken,
        expireLe: new Date(data.linkExpirationDateTime),
      };
    },

    async relire(reference: string): Promise<EtatLien | null> {
      const r = await envoyer(`/${encodeURIComponent(reference)}`, { method: 'GET' });
      if (r.status === 404) return null;
      if (!r.ok) throw new PrestataireIndisponible(r.status);
      const { data } = await lireJson(r, reponseRelecture);
      return {
        lien: data.linkStatus,
        tentative: data.paymentStatus,
        methode: data.paymentMethod,
        montant: data.amount,
        referencePrestataire: data.papiPaymentReference,
        jetonNotification: data.notificationToken,
        message: data.message,
      };
    },
  };
}
