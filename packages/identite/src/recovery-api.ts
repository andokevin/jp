/**
 * F0.3 — le client de la récupération de compte. Toutes les routes sont
 * publiques : aucun jeton n'est envoyé. Spec : `docs/specs/F0.3-recuperation.md` §5.
 */
import { auth, recovery } from '@jp/contracts';

import { createCaller, type ClientOptions } from './http.js';

export class RecoveryClient {
  private readonly call: ReturnType<typeof createCaller>;

  constructor(options: Omit<ClientOptions, 'token'>) {
    this.call = createCaller(options);
  }

  async request(body: recovery.RecoveryRequest): Promise<recovery.RecoveryAccepted> {
    return recovery.RecoveryAcceptedSchema.parse(
      await this.call('POST', recovery.PATHS.recuperation, body),
    );
  }

  async status(numero: string): Promise<recovery.RecoveryStatusResponse> {
    return recovery.RecoveryStatusSchema.parse(
      await this.call('GET', recovery.recoveryPath(numero)),
    );
  }

  async sendCode(numero: string): Promise<void> {
    await this.call('POST', recovery.recoveryPath(numero, '/code'));
  }

  async confirm(numero: string, code: string): Promise<auth.SessionResponse> {
    return auth.SessionResponseSchema.parse(
      await this.call('POST', recovery.recoveryPath(numero, '/confirmer'), { code }),
    );
  }
}
