/**
 * Le client Didit — F0.6, spec technique §4
 *
 * **Deux appels, et rien d'autre** : créer une session *(§4.1)* et lire une
 * décision *(§4.2)*. Tout le reste du module parle à l'interface
 * `Prestataire`, jamais à Didit : c'est ce qui rend le service testable avec un
 * faux prestataire, et ce qui borne le changement de fournisseur à ce fichier.
 *
 * **Ce fichier ne journalise rien.** Une réponse de décision porte le nom, la
 * date de naissance, le numéro de pièce et des liens présignés vers les images
 * *(D3)* ; la seule façon sûre de ne pas les écrire est de ne pas avoir de
 * logger ici. Les erreurs levées ne portent que le statut HTTP.
 */
import { z } from 'zod';

// ═══════════════════════════════════════════════════════════════════════════
// L'interface que le module consomme
// ═══════════════════════════════════════════════════════════════════════════

export interface DemandeSession {
  /** L'identifiant de l'utilisateur — rend la création idempotente (D5). */
  readonly vendorData: string;
  /** Le nom du titulaire Mobile Money, tel que déclaré (D6). */
  readonly nomTitulaire: string;
  /** Code ISO 639-1. `mg` n'est pas garanti chez Didit (§13, point 2). */
  readonly langue: string;
}

export interface SessionPrestataire {
  readonly sessionId: string;
  /** Droit au porteur : rendu au déposant, jamais écrit ni journalisé (§3.2). */
  readonly url: string;
  readonly statut: string;
  readonly fluxId: string;
  readonly fluxVersion: number;
}

export type TypePiece = 'recto' | 'verso' | 'portrait';

export interface Prestataire {
  creerSession(demande: DemandeSession): Promise<SessionPrestataire>;
  lireDecision(sessionId: string): Promise<Decision>;
  /**
   * Un lien présigné, de courte durée, vers une image de la pièce — ou `null`.
   * **Appelé par `accesDocument` seulement**, après écriture du journal (§9).
   */
  lienPiece(sessionId: string, type: TypePiece): Promise<string | null>;
}

/** Le prestataire ne répond pas, ou répond une erreur 5xx : on réessaiera. */
export class PrestataireIndisponible extends Error {
  override readonly name = 'PrestataireIndisponible';
  constructor(readonly statutHttp: number | null) {
    super(`prestataire indisponible${statutHttp === null ? '' : ` (HTTP ${statutHttp})`}`);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// Ce qu'on lit de Didit — et seulement cela
// ═══════════════════════════════════════════════════════════════════════════

/**
 * `.passthrough()` n'est utilisé NULLE PART : un champ que ce schéma ne nomme
 * pas n'entre pas dans le processus. C'est `D3` appliqué au typage — les liens
 * d'images, l'adresse, le nom complet sont retirés dès l'analyse.
 */
const avertissement = z.object({ risk: z.string() });
const controle = z.object({
  status: z.string(),
  warnings: z.array(avertissement).nullish(),
});

const verificationPiece = controle.extend({
  // Lus en mémoire par `lireVerdict`, jamais ailleurs (D3, D4).
  date_of_birth: z.string().nullish(),
  expiration_date: z.string().nullish(),
  issuing_state: z.string().nullish(),
  document_number: z.string().nullish(),
});

export const DecisionSchema = z.object({
  session_id: z.string(),
  status: z.string(),
  // Les tableaux AU PLURIEL (v3). Les champs singuliers v2 sont ignorés (§4.2).
  id_verifications: z.array(verificationPiece).nullish(),
  liveness_checks: z.array(controle).nullish(),
  face_matches: z.array(controle).nullish(),
  aml_screenings: z.array(controle).nullish(),
});
export type Decision = z.infer<typeof DecisionSchema>;

/**
 * Les seuls champs d'image lus, par `lienPiece` uniquement. Un schéma à part :
 * `DecisionSchema`, lui, ne doit JAMAIS les porter — le travailleur de
 * décision n'a aucune raison de voir un lien vers un visage.
 */
const CHAMP_IMAGE: Readonly<Record<TypePiece, 'front_image' | 'back_image' | 'portrait_image'>> = {
  recto: 'front_image',
  verso: 'back_image',
  portrait: 'portrait_image',
};
const ImagesSchema = z.object({
  id_verifications: z
    .array(
      z.object({
        front_image: z.string().url().nullish(),
        back_image: z.string().url().nullish(),
        portrait_image: z.string().url().nullish(),
      }),
    )
    .nullish(),
});

const SessionCreeeSchema = z.object({
  session_id: z.string().min(1),
  url: z.string().url(),
  status: z.string(),
  workflow_id: z.string(),
  workflow_version: z.number().int(),
});

// ═══════════════════════════════════════════════════════════════════════════
// Le client
// ═══════════════════════════════════════════════════════════════════════════

export interface OptionsDidit {
  readonly cleApi: string;
  readonly fluxId: string;
  readonly urlBase: string;
  readonly urlRetour: string;
  readonly fetch?: typeof fetch;
  /** Didit coupe ses webhooks à 5 s ; nous nous donnons un peu plus. */
  readonly delaiMs?: number;
}

/**
 * Découpe le nom déclaré en `last_name` / `first_name`.
 *
 * **Convention malgache retenue : le premier mot est le nom de famille**, comme
 * sur la CIN (« RAKOTO Jean Claude »). C'est une hypothèse, pas une
 * normalisation : on ne retire ni accent ni casse (voir `accountHolder`). Didit
 * compare le nom complet (`FULL_NAME_MISMATCH_WITH_PROVIDED`), l'ordre compte
 * donc moins que l'orthographe — mais c'est le premier réglage à reprendre si
 * `verification_refus_total{motif="NOM_MOBILE_MONEY_DIFFERENT"}` monte (§11).
 */
export function decouperNom(nom: string): { first_name?: string; last_name: string } {
  const mots = nom.trim().split(/\s+/);
  const [premier, ...reste] = mots;
  return reste.length > 0
    ? { last_name: premier!, first_name: reste.join(' ') }
    : { last_name: premier! };
}

export function creerClientDidit(options: OptionsDidit): Prestataire {
  const f = options.fetch ?? globalThis.fetch.bind(globalThis);
  const delai = options.delaiMs ?? 10_000;

  async function appeler(chemin: string, init: RequestInit): Promise<unknown> {
    let reponse: Response;
    try {
      reponse = await f(`${options.urlBase}${chemin}`, {
        ...init,
        headers: {
          'x-api-key': options.cleApi,
          accept: 'application/json',
          ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
        },
        signal: AbortSignal.timeout(delai),
      });
    } catch {
      // Coupure réseau, DNS, délai dépassé : indisponible, donc réessayable.
      throw new PrestataireIndisponible(null);
    }
    // 429 et 5xx se réessaient ; 4xx est NOTRE faute (clé, flux, corps) et ne
    // se corrige pas en insistant — l'erreur remonte telle quelle.
    if (reponse.status === 429 || reponse.status >= 500) {
      throw new PrestataireIndisponible(reponse.status);
    }
    if (!reponse.ok) {
      throw new Error(
        `Didit a refusé la requête ${init.method} ${chemin} (HTTP ${reponse.status})`,
      );
    }
    return reponse.json();
  }

  return {
    async creerSession(demande) {
      const brut = await appeler('/v3/session/', {
        method: 'POST',
        body: JSON.stringify({
          workflow_id: options.fluxId,
          vendor_data: demande.vendorData,
          language: demande.langue,
          callback: options.urlRetour,
          callback_method: 'initiator',
          expected_details: decouperNom(demande.nomTitulaire),
          // `metadata` VIDE, exprès : tout ce qu'on y mettrait reviendrait dans
          // chaque webhook et dormirait chez le prestataire (§4.1).
        }),
      });
      const s = SessionCreeeSchema.parse(brut);
      return {
        sessionId: s.session_id,
        url: s.url,
        statut: s.status,
        fluxId: s.workflow_id,
        fluxVersion: s.workflow_version,
      };
    },

    async lireDecision(sessionId) {
      const brut = await appeler(`/v3/session/${encodeURIComponent(sessionId)}/decision/`, {
        method: 'GET',
      });
      return DecisionSchema.parse(brut);
    },

    async lienPiece(sessionId, type) {
      const brut = await appeler(`/v3/session/${encodeURIComponent(sessionId)}/decision/`, {
        method: 'GET',
      });
      const images = ImagesSchema.parse(brut);
      return images.id_verifications?.[0]?.[CHAMP_IMAGE[type]] ?? null;
    },
  };
}

/**
 * Le prestataire quand la vérification n'est pas configurée *(poste de
 * développement sans compte Didit)*. Toute demande rend « indisponible » —
 * le même 503 qu'une panne, parce que c'en est une vue de la boutique.
 */
export const PRESTATAIRE_ABSENT: Prestataire = {
  creerSession: () => Promise.reject(new PrestataireIndisponible(null)),
  lireDecision: () => Promise.reject(new PrestataireIndisponible(null)),
  lienPiece: () => Promise.reject(new PrestataireIndisponible(null)),
};
