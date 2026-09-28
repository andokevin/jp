/**
 * @jp/identite — le parcours d'authentification, sans écran
 *
 * **Ce paquet ne rend rien.** Il porte les décisions du parcours F0.1 —
 * les transitions, la distribution d'un code collé, les mots des trois
 * écrans — et laisse à chaque application le soin de les afficher :
 * `apps/web` en HTML, `apps/mobile` en React Native.
 *
 * C'est la même frontière que celle de `@jp/ui`, appliquée à un domaine
 * plutôt qu'au design system. La raison est identique : le DOM et React
 * Native n'ont ni les mêmes éléments ni les mêmes styles, mais « hors ligne
 * désactive le bouton » et « un code refusé garde les six chiffres » sont
 * vrais des deux côtés. Réécrire ces règles pour le mobile, c'est signer
 * pour deux comportements qui divergeront — et la divergence tombera sur
 * l'écran de connexion, celui que tout le monde traverse.
 *
 * **Le hook est ici lui aussi, et ce n'est pas une entorse.** `react` n'est
 * pas un moteur de rendu — `react-dom` et `react-native` le sont, et ni l'un
 * ni l'autre n'est importé ici. `useReducer` se comporte à l'identique sous
 * les deux. React est donc déclaré en dépendance de PAIR : le paquet emprunte
 * celui de l'application, il n'en apporte pas un second (voir `package.json`).
 *
 * Aucune dépendance à `document`, à une vue, ni à une application.
 */
export * from './flow.js';
export * from './otp-boxes.js';
export * from './labels.js';
export * from './api.js';
export * from './hook.js';
export * from './request-cache.js';

/**
 * F0.6 — la vérification de boutique. Même frontière que ci-dessus : les
 * transitions, les libellés et le client HTTP ici, le rendu dans chaque
 * application.
 */
export * from './verification-flow.js';
export * from './verification-api.js';
export * from './verification-labels.js';
export * from './verification-hook.js';

// ── F0.2 — session longue, rotation, multi-appareil ─────────────────────────
export * from './client.js';
export * from './codes.js';
export * from './appareil.js';
export * from './reverify.js';
export * from './reverify-hook.js';
export * from './appareils.js';
export * from './appareils-hook.js';

// ── F0.11 — « Mon compte » : désactivation, suppression programmée ──────────
// Même frontière : l'état et ses règles ici, les quatre écrans dans l'application.
export * from './account-labels.js';
export * from './account-api.js';
export * from './account-flow.js';
export * from './account-hook.js';

// ── F0.5 — le profil acheteur ───────────────────────────────────────────────
// `http.ts` : l'appel partagé par les clients de domaine (profil, compte).
export * from './http.js';
export * from './profile-labels.js';
export * from './profile-api.js';
export * from './profile-flow.js';
export * from './profile-hook.js';

/** F0.8 — le choix de langue : la décision au lancement, l'envoi au compte. */
export * from './language-labels.js';
export * from './language.js';

/** F0.9 — l'économie de données : réseau lent, bandeau, copie sur le compte. */
export * from './data-saver-labels.js';
export * from './data-saver.js';

// F0.10 — consultation en invité
export * from './guest-labels.js';
export * from './guest.js';

// F0.12 — blocage d'un utilisateur
export * from './block-api.js';
export * from './block-flow.js';
export * from './block-hook.js';
export * from './block-labels.js';

// F0.3 — récupération de compte
export * from './recovery-api.js';
export * from './recovery-flow.js';
export * from './recovery-labels.js';

// F0.15 — changement d'adresse email
export * from './email-change-api.js';
export * from './email-change-flow.js';
export * from './email-change-hook.js';
export * from './email-change-labels.js';

// F0.16 — téléphone en contact de livraison
export * from './phone-api.js';
export * from './phone-flow.js';
export * from './phone-hook.js';
export * from './phone-labels.js';
