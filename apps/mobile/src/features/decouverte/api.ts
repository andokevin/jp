/**
 * Lot B — le client de la découverte (`GET /decouverte`). **Sans compte**,
 * comme la vitrine : la réponse est la même pour tout le monde et se met en
 * cache ; aucun jeton n'est envoyé.
 */
import { discovery } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { createCaller } from '@jp/identite';

import { requeteDecouverte, type DemandeDecouverte } from './vue.js';

export interface OptionsDecouverte {
  readonly base: string;
  readonly language?: Language;
  readonly dataSaver?: boolean;
  readonly fetch?: typeof fetch;
}

export class ClientDecouverte {
  private readonly appeler: ReturnType<typeof createCaller>;

  constructor(o: OptionsDecouverte) {
    this.appeler = createCaller({ ...o, token: () => null });
  }

  async decouvrir(d: DemandeDecouverte = {}): Promise<discovery.Discovery> {
    return discovery.DiscoverySchema.parse(
      await this.appeler('GET', `${discovery.PATHS.decouverte}${requeteDecouverte(d)}`),
    );
  }
}
