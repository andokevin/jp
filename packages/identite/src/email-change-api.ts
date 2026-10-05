/**
 * F0.15 — le client du changement d'adresse. Spec : `docs/specs/F0.15-changement-email.md` D1.
 *
 * Tout passe par `/moi` avec le jeton de session, sauf `contest` : le lien de
 * contestation arrive par courriel, sans session (on construit alors le
 * client sans `token`).
 */
import { emailChange } from '@jp/contracts';

import { createCaller, type ClientOptions } from './http.js';

export class EmailChangeClient {
  private readonly call: ReturnType<typeof createCaller>;

  constructor(options: ClientOptions) {
    this.call = createCaller(options);
  }

  async state(): Promise<emailChange.EmailChangeState> {
    return emailChange.EmailChangeStateSchema.parse(
      await this.call('GET', emailChange.PATHS.changement),
    );
  }

  /** RE-4 — abandonne l'ouverte, envoie un code à l'ANCIENNE adresse. */
  async start(): Promise<emailChange.EmailChangeSent> {
    return emailChange.EmailChangeSentSchema.parse(
      await this.call('POST', emailChange.PATHS.changement),
    );
  }

  async verifyOld(code: string): Promise<emailChange.EmailChangeRequest> {
    return emailChange.EmailChangeRequestSchema.parse(
      await this.call('POST', emailChange.PATHS.ancienne, { code }),
    );
  }

  /** RE-3 — la même réponse, adresse libre ou prise. */
  async setNew(newEmail: string): Promise<emailChange.EmailChangeSent> {
    return emailChange.EmailChangeSentSchema.parse(
      await this.call('POST', emailChange.PATHS.nouvelle, { newEmail }),
    );
  }

  async confirm(code: string): Promise<emailChange.EmailChangeDone> {
    return emailChange.EmailChangeDoneSchema.parse(
      await this.call('POST', emailChange.PATHS.confirmer, { code }),
    );
  }

  /** RE-5 — publique : le jeton du lien suffit. */
  async contest(token: string): Promise<emailChange.EmailChangeDone> {
    return emailChange.EmailChangeDoneSchema.parse(
      await this.call('POST', emailChange.PATHS.contester, { token }),
    );
  }
}
