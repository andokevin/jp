/**
 * Notification — le courriel (lot MVP 1)
 *
 * Spec : docs/specs/courriels-brevo.md. Jusqu'ici aucun courriel ne partait :
 * le code de connexion ne s'affichait qu'en développement (`OTP_EN_CLAIR`).
 * Le fournisseur réel est Brevo (API transactionnelle) ; en développement,
 * un fournisseur qui n'envoie rien.
 *
 * **Le fournisseur est branché une fois, au démarrage** (`brancherCourriel`,
 * dans `main.ts`) : les codes partent de quatre endroits du module identite,
 * au fond de services sans dépendances injectées ; leur faire passer un
 * paramètre traverserait six signatures pour un objet qui ne change jamais
 * pendant la vie du processus.
 */
import { translate, type Language } from '@jp/i18n';

import { journal } from '../../observabilite/index.js';

export interface EnvoiCourriel {
  readonly a: string;
  readonly sujet: string;
  readonly texte: string;
}

export interface FournisseurCourriel {
  /** Lève si l'envoi échoue ; rend la référence du fournisseur. */
  envoyer(envoi: EnvoiCourriel): Promise<{ readonly reference: string }>;
  readonly nom: string;
  /** Faux pour le fournisseur de développement. */
  readonly reel: boolean;
}

/**
 * Le fournisseur de développement : n'envoie rien. Le texte n'est affiché
 * qu'avec `OTP_EN_CLAIR=1` — un courriel de code contient un code.
 */
export const FOURNISSEUR_COURRIEL_DEV: FournisseurCourriel = {
  nom: 'developpement',
  reel: false,
  envoyer: async ({ a, sujet }) => {
    if (process.env['OTP_EN_CLAIR'] === '1')
      console.warn(`⚠️  [DEV] courriel pour ${a} : ${sujet}`);
    return { reference: 'dev' };
  },
};

export const URL_BREVO = 'https://api.brevo.com/v3/smtp/email';

export interface OptionsBrevo {
  readonly cle: string;
  /** L'adresse d'envoi, vérifiée chez Brevo. */
  readonly expediteur: string;
  readonly nomExpediteur: string;
  readonly fetch?: typeof fetch;
}

/** Brevo — `POST /v3/smtp/email`, la clé dans l'en-tête `api-key`. 201 : `{ messageId }`. */
export function brevo(o: OptionsBrevo): FournisseurCourriel {
  const f = o.fetch ?? fetch;
  return {
    nom: 'brevo',
    reel: true,
    async envoyer({ a, sujet, texte }) {
      const r = await f(URL_BREVO, {
        method: 'POST',
        headers: {
          'api-key': o.cle,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { email: o.expediteur, name: o.nomExpediteur },
          to: [{ email: a }],
          subject: sujet,
          textContent: texte,
        }),
      });
      if (!r.ok) throw new Error(`Brevo a répondu ${r.status}`);
      const corps = (await r.json()) as { messageId?: unknown };
      return { reference: typeof corps.messageId === 'string' ? corps.messageId : '' };
    },
  };
}

let fournisseur: FournisseurCourriel = FOURNISSEUR_COURRIEL_DEV;

/** Au démarrage (`main.ts`) ; dans un test, pour y mettre un faux. */
export function brancherCourriel(f: FournisseurCourriel): void {
  fournisseur = f;
}

/**
 * Envoie **sans faire attendre l'appelant** et sans lever : la demande de
 * code répond aussitôt, que le compte existe ou non (R-C9, F0.14 RD-4) — un
 * envoi attendu ferait durer plus longtemps la réponse quand l'adresse a un
 * compte. Un échec est journalisé (sans l'adresse) ; la personne redemande
 * un code.
 */
export function envoyerSansAttendre(envoi: EnvoiCourriel): Promise<void> {
  return fournisseur.envoyer(envoi).then(
    () => undefined,
    (e: unknown) => {
      journal('error', 'courriel:echec', {
        fournisseur: fournisseur.nom,
        motif: e instanceof Error ? e.message : String(e),
      });
    },
  );
}

/** Le courriel d'un code à six chiffres, dans la langue de la demande. */
export function courrielCode(
  a: string,
  code: string,
  ttlS: number,
  langue: Language,
): EnvoiCourriel {
  const minutes = Math.max(1, Math.round(ttlS / 60));
  return {
    a,
    sujet: translate('email.code.subject', langue, { code }),
    texte: translate('email.code.body', langue, { code, minutes }),
  };
}
