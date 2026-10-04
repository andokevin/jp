/**
 * F0.14 (D2) — le magasin de débit Redis
 *
 * Une clé = un ensemble trié (ZSET) dont les membres sont les demandes
 * acceptées et le score leur instant. Le « tout ou rien » de `consommer` est
 * un script Lua : Redis l'exécute d'un bloc, rien ne s'intercale — deux
 * instances de l'API, ou deux demandes simultanées, ne passent pas toutes
 * deux sous le plafond.
 *
 * **Redis n'est pas autorité** : sa perte rouvre le débit (quelques courriels
 * de trop). Le compteur de tentatives de saisie, lui, reste en base.
 */
import { randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';

import type { EntreeDebit, MagasinDebit } from './debit.js';

/*
 * Limites connues, assumées :
 *   · `maintenant` vient du Node de chaque instance : un écart d'horloge entre
 *     instances décale d'autant les fenêtres (quelques secondes sur des
 *     machines synchronisées NTP — sans effet sur des fenêtres d'une minute) ;
 *   · le script touche plusieurs clés : Redis **mono-nœud** ; en Cluster, il
 *     faudrait une étiquette de hachage commune ({…}) aux clés d'une demande.
 */

/**
 * KEYS : les clés, dans l'ordre des règles. ARGV : maintenant, puis (max,
 * fenêtre) par clé, puis un identifiant unique pour le membre ajouté (deux
 * demandes à la même milliseconde sont deux membres).
 *
 * Rend { indice refusé (1-based, 0 = aucun), attente en ms }.
 */
const SCRIPT_CONSOMMER = `
local maintenant = tonumber(ARGV[1])
local n = #KEYS
for i = 1, n do
  local max = tonumber(ARGV[2 * i])
  local fenetre = tonumber(ARGV[2 * i + 1])
  redis.call('ZREMRANGEBYSCORE', KEYS[i], '-inf', maintenant - fenetre)
  local compte = redis.call('ZCARD', KEYS[i])
  if compte >= max then
    local r = redis.call('ZRANGE', KEYS[i], compte - max, compte - max, 'WITHSCORES')
    local attente = tonumber(r[2]) + fenetre - maintenant
    if attente < 0 then attente = 0 end
    return { i, attente }
  end
end
local membre = ARGV[1] .. ':' .. ARGV[2 * n + 2]
for i = 1, n do
  local fenetre = tonumber(ARGV[2 * i + 1])
  redis.call('ZADD', KEYS[i], maintenant, membre)
  redis.call('PEXPIRE', KEYS[i], fenetre)
end
return { 0, 0 }
`;

/** La fenêtre FIXE de `Limiteur.verifier`, pour les autres routes : INCR + PEXPIRE. */
const SCRIPT_INCREMENTER = `
local c = redis.call('INCR', KEYS[1])
if c == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return { c, redis.call('PTTL', KEYS[1]) }
`;

export class MagasinDebitRedis implements MagasinDebit {
  constructor(
    private readonly redis: Redis,
    /** Un préfixe par environnement : deux déploiements sur un même Redis ne se mélangent pas. */
    private readonly prefixe: string = 'jp:debit:',
    /**
     * Appelé quand Redis ne répond pas. La plateforme n'importe pas
     * l'observabilité : `main.ts` branche ici sa mesure.
     */
    private readonly surPanne: (erreur: unknown) => void = () => undefined,
  ) {}

  /*
   * D2 — **Redis en panne OUVRE le débit** : on laisse passer, on le signale.
   * Lever ici ferait répondre 500 à toute demande de code — et à toute route
   * qui passe par `verifier` — le temps que Redis revienne : une panne de
   * cache deviendrait une panne de connexion pour tout le monde (défaut
   * trouvé en revue). Le prix : quelques courriels de trop pendant la panne.
   */

  async incrementer(cle: string, fenetreMs: number) {
    try {
      const [compte, pttl] = (await this.redis.eval(
        SCRIPT_INCREMENTER,
        1,
        this.prefixe + cle,
        String(fenetreMs),
      )) as [number, number];
      return { compte, expireDansMs: Math.max(0, pttl) };
    } catch (erreur) {
      this.surPanne(erreur);
      return { compte: 1, expireDansMs: fenetreMs };
    }
  }

  async reinitialiser(cle: string): Promise<void> {
    await this.redis.del(this.prefixe + cle);
  }

  async consommer(
    entrees: readonly EntreeDebit[],
    maintenant: number,
  ): Promise<{ readonly refusee: number | null; readonly attendreMs: number }> {
    if (entrees.length === 0) return { refusee: null, attendreMs: 0 };
    try {
      const [indice, attendreMs] = (await this.redis.eval(
        SCRIPT_CONSOMMER,
        entrees.length,
        ...entrees.map((e) => this.prefixe + e.cle),
        String(maintenant),
        ...entrees.flatMap((e) => [String(e.max), String(e.fenetreMs)]),
        randomUUID(),
      )) as [number, number];
      return indice === 0 ? { refusee: null, attendreMs: 0 } : { refusee: indice - 1, attendreMs };
    } catch (erreur) {
      this.surPanne(erreur);
      return { refusee: null, attendreMs: 0 };
    }
  }
}
