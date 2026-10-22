/** F13.7 — la logique pure des écrans juridiques. */
import { legal } from '@jp/contracts';

/** Le paramètre de route `/juridique/[doc]`, validé : inconnu → `null`. */
export function documentDe(brut: string | string[] | undefined): legal.LegalDocumentKey | null {
  const v = Array.isArray(brut) ? brut[0] : brut;
  return (legal.LEGAL_DOCUMENTS as readonly string[]).includes(v ?? '')
    ? (v as legal.LegalDocumentKey)
    : null;
}
