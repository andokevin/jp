/**
 * Mobile — questions publiques (V2-6 : F1.20)
 *
 * La section « Questions (n) » sous une fiche, et « Questions des clientes »
 * côté boutique.
 */
export const DOMAINE = 'questions' as const;

export { ClientQuestions } from './api.js';
export { LIBELLES_QUESTIONS, type LibellesQuestions } from './libelles.js';
export { useQuestionsFiche, type UseQuestionsFiche } from './hooks/useQuestionsFiche.js';
export { useQuestionsBoutique, type UseQuestionsBoutique } from './hooks/useQuestionsBoutique.js';
export { SectionQuestions } from './composants/SectionQuestions.js';
export { EcranQuestionsBoutique } from './ecrans/EcranQuestionsBoutique.js';
