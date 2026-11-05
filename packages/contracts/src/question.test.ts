/** V2-6 — le filtre des questions (CA5) et ses schémas. */
import { describe, expect, it } from 'vitest';
import { inviteASortir, problemeTexte, QuestionCreateSchema, QUESTION_MAX } from './question.js';

describe('CA5 — rester sur JP', () => {
  it('une autre messagerie est repérée, un mot ordinaire non', () => {
    expect(inviteASortir('On continue sur WhatsApp ?')).toBe(true);
    expect(inviteASortir('écris-moi en inbox')).toBe(true);
    expect(inviteASortir('Mon FB : hanta')).toBe(true);
    expect(inviteASortir('La robe est-elle en coton ?')).toBe(false);
  });

  it('le motif nommé : coordonnées d’abord, puis sortie', () => {
    expect(problemeTexte('034 12 345 67')).toBe('coordonnees');
    expect(problemeTexte('sur messenger')).toBe('sortie');
    expect(problemeTexte('Taille 38 ?')).toBeNull();
  });

  it('le schéma : texte nettoyé, borné, motif dans le message', () => {
    expect(QuestionCreateSchema.parse({ text: '  Taille M ?  ' }).text).toBe('Taille M ?');
    expect(QuestionCreateSchema.safeParse({ text: 'x'.repeat(QUESTION_MAX + 1) }).success).toBe(
      false,
    );
    const r = QuestionCreateSchema.safeParse({ text: 'viens sur whatsapp' });
    expect(r.error?.issues[0]?.message).toBe('sortie');
  });
});
