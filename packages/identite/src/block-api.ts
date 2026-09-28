/**
 * F0.12 — le client des blocages. Spec : `docs/specs/F0.12-blocage.md` §4.
 */
import { block } from '@jp/contracts';

import { createCaller, type ClientOptions } from './http.js';

export class BlockClient {
  private readonly call: ReturnType<typeof createCaller>;

  constructor(options: ClientOptions) {
    this.call = createCaller(options);
  }

  /** Idempotent (RB-6) : rappeler rend le blocage d'origine. */
  async block(userId: string): Promise<block.BlockResponse> {
    return block.BlockResponseSchema.parse(await this.call('PUT', block.blockPath(userId)));
  }

  /** Idempotent : 204 même si rien n'était bloqué. */
  async unblock(userId: string): Promise<void> {
    await this.call('DELETE', block.blockPath(userId));
  }

  async list(cursor: string | null = null): Promise<block.BlockList> {
    const query = cursor ? `?curseur=${encodeURIComponent(cursor)}` : '';
    return block.BlockListSchema.parse(await this.call('GET', `${block.PATHS.blocages}${query}`));
  }
}
