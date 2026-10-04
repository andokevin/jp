/**
 * Un Redis pour les tests — F0.14.
 *
 * `JP_TEST_REDIS_URL` posé (poste de développement sans moteur de conteneurs) :
 * on s'y connecte, dans une base numérotée à part que le test vide. Sinon, un
 * conteneur jetable, comme `jobs.test.ts`.
 */
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { Redis } from 'ioredis';

export interface RedisDeTest {
  readonly url: string;
  readonly client: () => Redis;
  readonly arreter: () => Promise<void>;
}

export async function demarrerRedis(): Promise<RedisDeTest> {
  const clients: Redis[] = [];
  const local = process.env['JP_TEST_REDIS_URL'];
  let conteneur: StartedRedisContainer | null = null;
  const url = local
    ? `${local.replace(/\/\d*$/, '')}/15`
    : await (async () => {
        conteneur = await new RedisContainer('redis:7-alpine').start();
        return `redis://${conteneur.getHost()}:${conteneur.getPort()}`;
      })();
  const client = () => {
    const c = new Redis(url, { maxRetriesPerRequest: 2 });
    clients.push(c);
    return c;
  };
  if (local) await client().flushdb();
  return {
    url,
    client,
    arreter: async () => {
      // `disconnect` et non `quit` : un client déjà fermé (test de panne) ferait lever `quit`.
      for (const c of clients) c.disconnect();
      await (conteneur as StartedRedisContainer | null)?.stop();
    },
  };
}
