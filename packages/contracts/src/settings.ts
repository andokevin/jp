/**
 * Contrat — les réglages du compte (F0.8 : la langue)
 *
 * Spec : `docs/specs/F0.8-langue.md` §4. Clés JSON en français, identifiants de
 * schéma en anglais — la convention du dépôt.
 */
import { z } from 'zod';

/**
 * Les langues que l'INTERFACE propose (RL-1). `@jp/i18n` en déclare trois ;
 * l'anglais reste une langue du serveur — messages d'API, administration —
 * pas un choix d'écran. Même liste que `SCREEN_LANGUAGES` de `@jp/identite`,
 * qui la reprend d'ici.
 */
export const APP_LANGUAGES = ['mg', 'fr'] as const;
export type AppLanguage = (typeof APP_LANGUAGES)[number];

/** `PUT /moi/langue`. `.strict()` : un champ mal nommé est un 400, pas un choix ignoré. */
export const LanguageRequestSchema = z.object({ langue: z.enum(APP_LANGUAGES) }).strict();
export type LanguageRequest = z.infer<typeof LanguageRequestSchema>;

export const LanguageResponseSchema = z.object({ langue: z.enum(APP_LANGUAGES) });
export type LanguageResponse = z.infer<typeof LanguageResponseSchema>;

export const PATHS = { langue: '/moi/langue' } as const;
