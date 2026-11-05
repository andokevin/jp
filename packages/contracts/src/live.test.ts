/** V2-4a — le contrat du direct. */
import { describe, expect, it } from 'vitest';
import {
  contientCoordonnees,
  LiveCreateSchema,
  LiveMessageCreateSchema,
  LIVE_MESSAGE_MAX,
  PATHS,
} from './live.js';

describe('contientCoordonnees (R-X1)', () => {
  it('huit chiffres ou plus, séparés ou non', () => {
    expect(contientCoordonnees('034 12 345 67')).toBe(true);
    expect(contientCoordonnees('+261341234567')).toBe(true);
    expect(contientCoordonnees('034.12.345.67')).toBe(true);
    expect(contientCoordonnees('Taille 38, 2 pièces à 45 000 Ar')).toBe(false);
  });
});

describe('schémas', () => {
  it('un message : court, sans numéro, sans clé de plus', () => {
    expect(LiveMessageCreateSchema.safeParse({ text: ' Taille M ? ' }).data?.text).toBe(
      'Taille M ?',
    );
    expect(LiveMessageCreateSchema.safeParse({ text: '' }).success).toBe(false);
    expect(
      LiveMessageCreateSchema.safeParse({ text: 'x'.repeat(LIVE_MESSAGE_MAX + 1) }).success,
    ).toBe(false);
    const tel = LiveMessageCreateSchema.safeParse({ text: 'Appelez 0341234567' });
    expect(tel.success).toBe(false);
    expect(tel.error?.issues[0]?.message).toBe('coordonnees');
  });

  it('un direct : un titre ; articles sans doublon, 0 par défaut', () => {
    expect(LiveCreateSchema.parse({ title: 'Soirée wax' }).articleIds).toEqual([]);
    const id = crypto.randomUUID();
    expect(LiveCreateSchema.safeParse({ title: 'X', articleIds: [id, id] }).success).toBe(false);
    expect(LiveCreateSchema.safeParse({ title: ' ' }).success).toBe(false);
  });

  it('les chemins', () => {
    expect(PATHS.demarrer()).toBe('/boutique/directs/:id/demarrer');
    expect(PATHS.moderer('a', 'b')).toBe('/boutique/directs/a/messages/b');
    expect(PATHS.messages('x')).toBe('/directs/x/messages');
  });
});
