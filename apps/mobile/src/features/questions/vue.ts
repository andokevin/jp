/** V2-6 — les questions côté écran, logique pure. */
import { question } from '@jp/contracts';

import type { LibellesQuestions } from './libelles.js';

/** Ce que la fiche montre replié : les premières (le serveur met les répondues devant). */
export function visibles(
  elements: readonly question.Question[],
  deplie: boolean,
): readonly question.Question[] {
  return deplie ? elements : elements.slice(0, question.QUESTIONS_VISIBLES);
}

/** Le refus du filtre, lu sur l'écran AVANT l'envoi (la même règle que le serveur). */
export function refusLocal(l: LibellesQuestions, texte: string): string | null {
  const p = question.problemeTexte(texte);
  return p ? l.refus[p] : null;
}

/** L'auteur affiché : « Vous », un prénom, ou « Une cliente ». */
export function auteurQuestion(l: LibellesQuestions, q: question.Question): string {
  if (q.mine) return l.vous;
  return q.author ?? l.cliente;
}

/** « 12 nov. » — à l'heure de Madagascar. */
export function dateCourte(l: LibellesQuestions, iso: string): string {
  const d = new Date(new Date(iso).getTime() + 3 * 3_600_000);
  return `${d.getUTCDate()} ${l.mois[d.getUTCMonth()] ?? ''}`.trim();
}

/** Ajoute une question posée en tête de la page déjà lue, et compte une de plus. */
export function ajouterPosee(
  page: question.QuestionPage,
  q: question.Question,
): question.QuestionPage {
  return { ...page, count: page.count + 1, elements: [q, ...page.elements] };
}
