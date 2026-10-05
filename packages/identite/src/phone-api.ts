/**
 * F0.16 — le client du téléphone. Spec : `docs/specs/F0.16-telephone.md` D2.
 */
import { phone } from '@jp/contracts';

import { createCaller, type ClientOptions } from './http.js';

export class PhoneClient {
  private readonly call: ReturnType<typeof createCaller>;

  constructor(options: ClientOptions) {
    this.call = createCaller(options);
  }

  async state(): Promise<phone.PhoneState> {
    return phone.PhoneStateSchema.parse(await this.call('GET', phone.PATHS.telephone));
  }

  /** Enregistre le numéro ; un SMS part sauf s'il est déjà vérifié (RT-6). */
  async submit(numero: string): Promise<phone.PhoneSent> {
    return phone.PhoneSentSchema.parse(
      await this.call('POST', phone.PATHS.telephone, { phone: numero }),
    );
  }

  async verify(code: string): Promise<phone.PhoneState> {
    return phone.PhoneStateSchema.parse(await this.call('POST', phone.PATHS.verifier, { code }));
  }
}
