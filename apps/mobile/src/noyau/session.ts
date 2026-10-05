/**
 * La session sur l'appareil — S8.2, à deux secrets depuis F0.2
 *
 * Les secrets vivent dans le **trousseau du système**, jamais dans le cache.
 * Une fuite du cache ne doit pas donner une session utilisable — et beaucoup
 * de téléphones d'entrée de gamme à Madagascar arrivent déjà rootés.
 *
 * **Ce module ne décide rien du serveur** : il range et il relit. C'est le
 * serveur qui dit si une session est VALIDE *(S3.3)* — un jeton non expiré
 * peut avoir été révoqué, et l'appareil ne peut pas le savoir.
 *
 * ⚠️ **L'échéance locale n'autorise ni n'interdit rien** *(spéc fonctionnelle
 * §5.5)*. Beaucoup de téléphones d'entrée de gamme perdent l'heure après une
 * batterie à plat : un téléphone en avance jetterait une session parfaitement
 * valide, un téléphone en retard enverrait des requêtes avec un jeton mort.
 * La règle est donc : **l'appareil ne décide jamais, il tente et il écoute la
 * réponse.** Ce que l'échéance évite, c'est un aller-retour inutile — rien de
 * plus. C'est pourquoi `etatSession` rend « ouverte » dès qu'il RESTE un
 * moyen de parler au serveur, même si le jeton d'accès paraît périmé : le
 * jeton de rafraîchissement prendra le relais au premier 401.
 *
 * Le magasin est **injecté**, jamais importé : voir `magasin.ts`.
 */
import { CLES, verifierTailleSecret, type Magasin, type MagasinLecture } from './magasin.js';

/**
 * Les secrets d'une session, tels qu'ils se rangent.
 *
 * Les trois champs de F0.2 sont **facultatifs**, et c'est ce qui fait que rien
 * ne casse pendant la bascule *(décision D8, séquencement §9)* : un serveur
 * qui n'émet pas encore de couple rend un jeton long tout seul, et
 * l'application continue de fonctionner sans rotation.
 */
export interface SecretsSession {
  readonly token: string;
  readonly expiresAt: number;
  readonly refreshToken?: string | undefined;
  readonly refreshExpiresAt?: number | undefined;
  readonly sessionId?: string | undefined;
}

/**
 * Trois situations, et elles ne se racontent pas pareil à l'utilisatrice :
 * « connectez-vous », « votre session a expiré », ou rien du tout.
 */
export type EtatSession =
  | { readonly quoi: 'aucune' }
  | { readonly quoi: 'perimee' }
  | ({ readonly quoi: 'ouverte' } & SecretsSession);

/**
 * Normalise une réponse du serveur — ouverture de session ou rotation.
 *
 * Les deux réponses portent les mêmes clés pour les mêmes choses ; seule
 * `SessionResponse` ajoute le profil, dont la session n'a que faire. Un
 * adaptateur ici évite que chaque appelant recopie la correspondance, et que
 * l'un des deux l'oublie.
 */
export function secretsDepuisReponse(reponse: {
  readonly token: string;
  readonly expiresAt: number;
  readonly jetonRafraichissement?: string | undefined;
  readonly rafraichissementExpireLe?: number | undefined;
  readonly sessionId?: string | undefined;
}): SecretsSession {
  return {
    token: reponse.token,
    expiresAt: reponse.expiresAt,
    refreshToken: reponse.jetonRafraichissement,
    refreshExpiresAt: reponse.rafraichissementExpireLe,
    sessionId: reponse.sessionId,
  };
}

/**
 * Range les secrets. **Efface ceux qui n'arrivent pas** : une rotation qui ne
 * rendrait plus de jeton long doit laisser le trousseau dans un état vrai, pas
 * garder l'ancien à côté du nouveau jeton d'accès.
 */
export async function ouvrirSession(secrets: SecretsSession, magasin: Magasin): Promise<void> {
  verifierTailleSecret(secrets.token);
  await magasin.ecrire(CLES.token, secrets.token);
  await magasin.ecrire(CLES.tokenExpiresAt, String(secrets.expiresAt));

  if (secrets.refreshToken !== undefined) {
    verifierTailleSecret(secrets.refreshToken);
    await magasin.ecrire(CLES.refreshToken, secrets.refreshToken);
  } else {
    await magasin.effacer(CLES.refreshToken);
  }

  await ecrireOuEffacer(magasin, CLES.refreshExpiresAt, secrets.refreshExpiresAt);
  await ecrireOuEffacer(magasin, CLES.sessionId, secrets.sessionId);
}

async function ecrireOuEffacer(
  magasin: Magasin,
  cle: string,
  valeur: string | number | undefined,
): Promise<void> {
  if (valeur === undefined) await magasin.effacer(cle);
  else await magasin.ecrire(cle, String(valeur));
}

export async function etatSession(magasin: MagasinLecture): Promise<EtatSession> {
  const token = await magasin.lire(CLES.token);
  if (!token) return { quoi: 'aucune' };

  const expiresAt = nombreOuZero(await magasin.lire(CLES.tokenExpiresAt));
  const refreshToken = (await magasin.lire(CLES.refreshToken)) ?? undefined;
  const refreshExpiresAt = refreshToken
    ? nombreOuZero(await magasin.lire(CLES.refreshExpiresAt))
    : undefined;
  const sessionId = (await magasin.lire(CLES.sessionId)) ?? undefined;

  const accesVivant = expiresAt > Date.now();
  // Le jeton long survit à l'accès : c'est tout l'objet de F0.2. Tant qu'il
  // reste valide, la session est ouverte même si l'accès paraît mort — la
  // rotation se fera au premier appel, sans que l'utilisatrice voie rien.
  const rafraichissementVivant = refreshToken !== undefined && (refreshExpiresAt ?? 0) > Date.now();

  if (!accesVivant && !rafraichissementVivant) return { quoi: 'perimee' };

  return {
    quoi: 'ouverte',
    token,
    expiresAt,
    refreshToken,
    refreshExpiresAt,
    sessionId,
  };
}

/** Une échéance illisible vaut zéro, donc périmée : on ne part pas avec un secret dont on ne sait rien. */
function nombreOuZero(brut: string | null): number {
  const n = brut ? Number(brut) : 0;
  return Number.isFinite(n) ? n : 0;
}

/**
 * Ferme la session **localement**.
 *
 * Elle ne révoque rien côté serveur : c'est un appel séparé, qui peut échouer
 * si le réseau est coupé. On efface d'abord ici — quelqu'un qui se déconnecte
 * dans un cybercafé ne doit pas dépendre du réseau pour que ses secrets
 * disparaissent de l'appareil.
 */
export async function fermerSession(magasin: Magasin): Promise<void> {
  await magasin.effacer(CLES.token);
  await magasin.effacer(CLES.tokenExpiresAt);
  await magasin.effacer(CLES.refreshToken);
  await magasin.effacer(CLES.refreshExpiresAt);
  await magasin.effacer(CLES.sessionId);
}

/**
 * Ce qu'on garde du compte HORS du trousseau — ni l'un ni l'autre n'est un
 * secret, et le trousseau est pour les secrets.
 *
 * Les deux servent au même écran, celui de la preuve d'identité *(D10)* :
 * l'adresse pour y envoyer un code, la présence d'un mot de passe pour savoir
 * s'il faut proposer un champ. Sans eux, cet écran aurait besoin d'un
 * aller-retour réseau avant de s'afficher — alors que tout son intérêt est
 * d'être immédiat, et que la réponse de rotation ne porte justement pas le
 * profil pour ne pas le transporter toutes les quinze minutes.
 */
export interface CompteLocal {
  readonly email: string;
  readonly aUnMotDePasse: boolean;
}

export async function memoriserCompte(compte: CompteLocal, magasin: Magasin): Promise<void> {
  await magasin.ecrire(CLES.email, compte.email);
  await magasin.ecrire(CLES.aUnMotDePasse, compte.aUnMotDePasse ? 'true' : 'false');
}

/**
 * F0.15 — l'adresse du compte a changé : la session reste, l'adresse rangée
 * suit (la preuve d'identité par code des appareils l'utilise, F0.2).
 */
export async function changerEmailCompte(magasin: Magasin, email: string): Promise<void> {
  await magasin.ecrire(CLES.email, email);
}

/**
 * Rend `null` tant qu'aucune session n'a été ouverte sur cet appareil.
 *
 * **Le doute sur le mot de passe répond « non »**, et ce n'est pas arbitraire :
 * un compte sans mot de passe à qui l'on propose le code s'en sort toujours,
 * là où un compte à qui l'on impose un champ qu'il n'a jamais rempli est
 * bloqué. On se trompe du côté qui laisse une issue.
 */
export async function compteLocal(magasin: MagasinLecture): Promise<CompteLocal | null> {
  const email = await magasin.lire(CLES.email);
  if (!email) return null;
  return { email, aUnMotDePasse: (await magasin.lire(CLES.aUnMotDePasse)) === 'true' };
}

// ═══════════════════════════════════════════════════════════════════════════
// Ce que l'application fait de cet état, au démarrage
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Où part-on, et pourquoi ?
 *
 * **Le motif porte DEUX conséquences** : une session périmée demande à la fois
 * d'effacer les secrets morts et de le dire à l'écran. Deux champs séparés
 * auraient dû rester d'accord pour toujours, alors qu'ils décrivent le même
 * fait.
 *
 * Le nettoyage n'est pas un détail : une session périmée laisse des secrets
 * dans le trousseau — inutilisables, mais présents, et présents pour toujours,
 * puisque `etatSession` les refuse à chaque démarrage et que plus rien ne les
 * relit. Des secrets morts qui traînent sur un appareil revendu d'occasion
 * n'ont aucune raison d'y être.
 *
 * ⚠️ **Il n'existe pas de motif « fermée par sécurité » ici, et c'est voulu.**
 * Une réutilisation détectée se produit en cours d'usage, pas au démarrage :
 * le client efface les secrets sur-le-champ, si bien que le lancement suivant
 * ne voit plus rien. Ce motif-là vit en mémoire, porté par `SessionRevoquee`
 * jusqu'à l'écran de connexion.
 */
export type Depart =
  | { readonly quoi: 'login'; readonly motif: 'aucune' | 'perimee' }
  | { readonly quoi: 'accueil'; readonly session: SecretsSession };

export function departDepuis(session: EtatSession): Depart {
  switch (session.quoi) {
    case 'ouverte':
      return {
        quoi: 'accueil',
        session: {
          token: session.token,
          expiresAt: session.expiresAt,
          refreshToken: session.refreshToken,
          refreshExpiresAt: session.refreshExpiresAt,
          sessionId: session.sessionId,
        },
      };
    case 'perimee':
      return { quoi: 'login', motif: 'perimee' };
    case 'aucune':
      return { quoi: 'login', motif: 'aucune' };
  }
}
