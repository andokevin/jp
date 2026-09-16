/**
 * Le client API authentifié — S8.3, étendu par F0.2
 *
 * **Il a vécu dans `apps/mobile/src/noyau`, et il en sort ici.** Le fichier
 * n'importait rien de React Native : c'était déjà du `fetch` et rien d'autre.
 * Le laisser là obligeait `apps/web` à en écrire un jumeau — avec les mêmes
 * pièges à retrouver un par un, dont celui du `this` de `fetch`, déjà payé une
 * fois. C'est la frontière que `IdentityClient` a franchie au sprint
 * précédent, appliquée cette fois au client général.
 *
 * Quatre choses qu'il fait, et qu'aucun écran ne doit refaire :
 *
 *   1. **poser `Idempotency-Key` automatiquement** sur toute écriture *(RB10)* ;
 *   2. **rafraîchir la session sur 401 et rejouer la requête** — sans que
 *      l'écran sache qu'un jeton a expiré *(F0.2, R-C2)* ;
 *   3. **remonter l'enveloppe d'erreur telle quelle** : son message est déjà
 *      traduit par le serveur ;
 *   4. **détecter le hors ligne** et le distinguer d'une panne serveur.
 *
 * Les deux invariants de la rotation, côté client :
 *
 *   · **Un seul rafraîchissement en vol.** Dix requêtes qui échouent ensemble
 *     partagent la même promesse — sinon dix rotations concurrentes partent,
 *     neuf perdent la course, et la grâce de 60 s du serveur devient le seul
 *     rempart contre une déconnexion que personne n'a demandée.
 *   · **La clé d'idempotence survit au rejeu** *(décision D5)*. Elle est
 *     calculée UNE FOIS, avant le premier envoi, et resservie telle quelle
 *     après la rotation. Une clé neuve ferait exécuter l'écriture deux fois —
 *     sur une commande, c'est un double achat.
 */
import { HEADERS, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';

import { Offline } from './api.js';
import { CODES, codeDe } from './codes.js';

/**
 * Le jeton en cours d'usage, tel que le client en a besoin.
 *
 * À ne pas confondre avec l'état de session de l'application, qui distingue
 * « aucune », « périmée » et « ouverte » : ici, on n'a que le cas ouvert — le
 * client n'appelle pas l'API sans jeton.
 */
export interface JetonEnCours {
  readonly token: string;
  readonly expiresAt: number;
}

/**
 * La session est morte et aucune rotation ne la rouvrira.
 *
 * **Deux motifs, parce qu'ils ne se racontent pas pareil** *(spéc
 * fonctionnelle §5.2 et §5.3)* :
 *
 *   · `perimee` — expiration ordinaire, plafond des 180 jours, révocation
 *     depuis un autre appareil, éviction par le plafond de cinq. Tous mènent
 *     au même écran avec la même phrase : les distinguer n'apporterait rien à
 *     qui vient de se faire couper volontairement, et renseignerait un
 *     attaquant.
 *   · `reutilisation` — un jeton rejoué hors grâce. C'est le SEUL cas où l'on
 *     explique : un retour muet à la connexion serait lu comme un bug, et
 *     c'est le seul endroit où l'on préfère inquiéter un peu.
 */
export class SessionRevoquee extends Error {
  override readonly name = 'SessionRevoquee';
  constructor(readonly motif: 'perimee' | 'reutilisation') {
    super(motif === 'reutilisation' ? 'session fermée par sécurité' : 'session expirée');
  }
}

export interface OptionsClient {
  readonly base: string;
  readonly langue?: Language;
  readonly economieDonnees?: boolean;
  /** Le libellé que l'appareil se donne — borné et nettoyé par `libelleValide`. */
  readonly libelleAppareil?: string;
  readonly session?: () => JetonEnCours | null;
  /**
   * La rotation, câblée par l'application : elle seule sait où dorment les
   * secrets *(trousseau sur mobile, mémoire sur le web tant que le cookie
   * httpOnly n'existe pas côté serveur)*.
   *
   * Trois issues, et le client les traite différemment :
   *   · un jeton → la requête est rejouée ;
   *   · `null` → il n'y avait rien à faire tourner (client F0.1, ou secret
   *     déjà effacé) : la session est déclarée périmée ;
   *   · une exception `SessionRevoquee` → la rotation a été refusée, et le
   *     motif vient de là. Elle traverse le client sans être retouchée.
   */
  readonly rafraichir?: () => Promise<JetonEnCours | null>;
  readonly fetch?: typeof fetch;
  /** Le générateur de clés. Injectable pour rendre les tests déterministes. */
  readonly nouvelleCle?: () => string;
}

const METHODES_ECRITURE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export class ClientApi {
  private readonly f: typeof fetch;
  private readonly nouvelleCle: () => string;
  /** La rotation en cours, partagée par tous les appels qui l'attendent. */
  private enVol: Promise<JetonEnCours | null> | null = null;

  constructor(private readonly options: OptionsClient) {
    // `.bind(globalThis)` n'est pas décoratif. Rangé dans un champ puis appelé
    // en `this.f(…)`, `fetch` reçoit l'instance comme `this` — ce que le
    // `fetch` d'un NAVIGATEUR refuse : « Illegal invocation ». Sur Hermes, le
    // `fetch` de React Native est un polyfill JS ordinaire et ne s'en émeut
    // pas ; dans un navigateur, chaque requête échouerait. Comme l'échec est
    // un `TypeError`, le `catch` plus bas le prendrait pour une coupure : on
    // annoncerait « pas de connexion » à quelqu'un de parfaitement connecté.
    this.f = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.nouvelleCle = options.nouvelleCle ?? (() => crypto.randomUUID());
  }

  /**
   * @param cleIdempotence à fournir SEULEMENT pour rejouer une requête
   *        précise — par exemple depuis la file hors ligne. Sinon une clé
   *        neuve est fabriquée, **une seule fois pour tous les essais**.
   */
  async appeler<T>(
    methode: string,
    chemin: string,
    corps?: unknown,
    cleIdempotence?: string,
  ): Promise<T> {
    // ── Le point qui compte : la clé, calculée ICI et nulle part ailleurs ──
    //
    // Avant le premier envoi, donc avant toute rotation. C'est la décision D5
    // rendue structurelle : le rejeu ne repasse pas par ce calcul, il ne peut
    // donc pas fabriquer une clé neuve.
    const cle = METHODES_ECRITURE.has(methode.toUpperCase())
      ? (cleIdempotence ?? this.nouvelleCle())
      : undefined;

    return this.envoyer<T>(methode, chemin, corps, cle, true);
  }

  lire<T>(chemin: string): Promise<T> {
    return this.appeler<T>('GET', chemin);
  }

  ecrire<T>(chemin: string, corps: unknown, cle?: string): Promise<T> {
    return this.appeler<T>('POST', chemin, corps, cle);
  }

  private async envoyer<T>(
    methode: string,
    chemin: string,
    corps: unknown,
    cle: string | undefined,
    peutRafraichir: boolean,
  ): Promise<T> {
    const enTetes: Record<string, string> = {
      'Content-Type': 'application/json',
      [HEADERS.language]: this.options.langue ?? DEFAULT_LANGUAGE,
    };
    if (this.options.economieDonnees) enTetes[HEADERS.dataSaver] = '1';
    if (this.options.libelleAppareil) enTetes[HEADERS.deviceLabel] = this.options.libelleAppareil;

    const session = this.options.session?.();
    if (session) enTetes['Authorization'] = `Bearer ${session.token}`;
    if (cle !== undefined) enTetes[HEADERS.idempotency] = cle;

    let reponse: Response;
    try {
      reponse = await this.f(`${this.options.base}${chemin}`, {
        method: methode,
        headers: enTetes,
        ...(corps !== undefined ? { body: JSON.stringify(corps) } : {}),
      });
    } catch {
      // `fetch` ne lève que sur un problème RÉSEAU. Une 500 est une réponse.
      throw new Offline('pas de connexion');
    }

    // Un 204 n'a pas de corps — `DELETE /identite/sessions/:id` en rend un.
    const lu: unknown = await reponse.json().catch(() => null);
    if (reponse.ok) return lu as T;

    // ── La rotation, tentée une seule fois et pour un seul code d'erreur ────
    //
    // `NON_AUTHENTIFIE` et rien d'autre. `IDENTIFIANTS_INCORRECTS` est aussi
    // un 401, mais il répond « ce mot de passe est faux » — faire tourner le
    // jeton n'y changerait rien et coûterait un aller-retour de plus sur un
    // réseau lent, pour reposer la même question.
    if (peutRafraichir && this.options.rafraichir && codeDe(lu) === CODES.nonAuthentifie) {
      const jeton = await this.rotationPartagee(this.options.rafraichir);
      // Rien à faire tourner : la session est morte, et l'écran de connexion
      // n'a pas à savoir laquelle des cinq raisons a joué.
      if (jeton === null) throw new SessionRevoquee('perimee');
      return this.envoyer<T>(methode, chemin, corps, cle, false);
    }

    throw lu as ApiError;
  }

  /**
   * Une rotation à la fois, quel que soit le nombre d'appels qui l'attendent.
   *
   * La promesse est rangée dans le champ AVANT d'être attendue : deux appels
   * du même tick trouvent la même. `finally` la retire — sans quoi un échec
   * resterait mémorisé et interdirait toute rotation ultérieure.
   */
  private rotationPartagee(rafraichir: () => Promise<JetonEnCours | null>) {
    this.enVol ??= (async () => rafraichir())().finally(() => {
      this.enVol = null;
    });
    return this.enVol;
  }
}
